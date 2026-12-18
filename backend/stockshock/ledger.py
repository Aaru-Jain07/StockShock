"""Double-entry ledger for pre-buy orders, in exact integer paise.

purchase: @tbo-cash -> inventory:<kind>:<where>.  An order starts as an INFLIGHT hold (pending in the cart),
then is COMMITTED (confirmed) or VOIDED (cancelled before confirming). Cancelling a confirmed order posts a
linked REFUND. Idempotency keys make every call safe to retry; every leg is appended to a SHA-256 hash chain."""
from __future__ import annotations

import hashlib
import json
import time
import uuid

from .store import LOCK, db

CASH = "@tbo-cash"
GENESIS = "0" * 64


def _paise(inr) -> int:
    v = int(round(float(inr) * 100))
    if v <= 0:
        raise ValueError("amount must be positive")
    return v


def _legs(c, txn: str, action: str, legs: list[tuple[str, int, str]]):
    """Append balanced legs (sum must be 0) to the hash chain."""
    if sum(a for _, a, _ in legs) != 0:
        raise ValueError("unbalanced entry")
    row = c.execute("SELECT hash FROM entries ORDER BY seq DESC LIMIT 1").fetchone()
    prev = row["hash"] if row else GENESIS
    now = time.time()
    for acct, amt, bucket in legs:
        h = hashlib.sha256(json.dumps([prev, txn, action, acct, amt, bucket, round(now, 6)]).encode()).hexdigest()
        c.execute("INSERT INTO entries (txn, action, account, amount, bucket, at, prev, hash) VALUES (?,?,?,?,?,?,?,?)",
                  (txn, action, acct, amt, bucket, round(now, 6), prev, h))
        prev = h


def _row(r) -> dict:
    d = dict(r)
    d["amount_inr"] = d["amount"] / 100
    d["meta"] = json.loads(d["meta"] or "{}")
    return d


def hold(idem: str, ref: str, amount_inr, kind: str, where: str, meta: dict | None = None) -> dict:
    if not idem or not ref:
        raise ValueError("idem and ref are required")
    amt, dest = _paise(amount_inr), f"inventory:{(kind or 'item').lower()}:{(where or 'any').lower()}"
    with LOCK:
        c = db()
        old = c.execute("SELECT * FROM txns WHERE idem=?", (idem,)).fetchone()
        if old:
            return {**_row(old), "replayed": True}
        tid, now = "tx_" + uuid.uuid4().hex[:12], time.time()
        c.execute("BEGIN IMMEDIATE")
        try:
            c.execute("INSERT INTO txns VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                      (tid, idem, ref, "purchase", CASH, dest, amt, "inflight", None, json.dumps(meta or {}), now, now))
            _legs(c, tid, "hold", [(CASH, -amt, "inflight"), (dest, amt, "inflight")])
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        return _row(c.execute("SELECT * FROM txns WHERE id=?", (tid,)).fetchone())


def _by_ref(c, ref: str):
    r = c.execute("SELECT * FROM txns WHERE ref=? AND kind='purchase'", (ref,)).fetchone()
    if not r:
        raise ValueError(f"no ledger hold for order {ref}")
    return r


def commit(ref: str) -> dict:
    with LOCK:
        c = db(); r = _by_ref(c, ref)
        if r["status"] == "applied":
            return {**_row(r), "replayed": True}
        c.execute("BEGIN IMMEDIATE")
        try:
            c.execute("UPDATE txns SET status='applied', updated=? WHERE id=?", (time.time(), r["id"]))   # trigger rejects illegal moves
            a = r["amount"]
            _legs(c, r["id"], "commit", [(r["source"], a, "inflight"), (r["destination"], -a, "inflight"),
                                         (r["source"], -a, "applied"), (r["destination"], a, "applied")])
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        return _row(c.execute("SELECT * FROM txns WHERE id=?", (r["id"],)).fetchone())


def cancel(ref: str) -> dict:
    """Void an inflight hold, or post a linked refund for a committed purchase. Idempotent."""
    with LOCK:
        c = db(); r = _by_ref(c, ref)
        if r["status"] == "void" or c.execute("SELECT 1 FROM txns WHERE parent=?", (r["id"],)).fetchone():
            return {**_row(r), "replayed": True}
        a = r["amount"]
        c.execute("BEGIN IMMEDIATE")
        try:
            if r["status"] == "inflight":
                c.execute("UPDATE txns SET status='void', updated=? WHERE id=?", (time.time(), r["id"]))
                _legs(c, r["id"], "void", [(r["source"], a, "inflight"), (r["destination"], -a, "inflight")])
                out_id = r["id"]
            else:
                out_id, now = "tx_" + uuid.uuid4().hex[:12], time.time()
                c.execute("INSERT INTO txns VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                          (out_id, f"refund:{ref}", ref, "refund", r["destination"], r["source"], a, "applied", r["id"], "{}", now, now))
                _legs(c, out_id, "refund", [(r["destination"], -a, "applied"), (r["source"], a, "applied")])
            c.execute("COMMIT")
        except Exception:
            c.execute("ROLLBACK")
            raise
        return _row(c.execute("SELECT * FROM txns WHERE id=?", (out_id,)).fetchone())


def verify() -> dict:
    with LOCK:
        rows = db().execute("SELECT * FROM entries ORDER BY seq").fetchall()
    prev, bad = GENESIS, None
    for r in rows:
        h = hashlib.sha256(json.dumps([prev, r["txn"], r["action"], r["account"], r["amount"], r["bucket"], r["at"]]).encode()).hexdigest()
        if r["prev"] != prev or r["hash"] != h:
            bad = r["seq"]; break
        prev = r["hash"]
    total = sum(r["amount"] for r in rows)
    return {"ok": bad is None and total == 0, "entries": len(rows), "head": prev, "broken_at": bad, "sum_paise": total}


def summary(limit: int = 60) -> dict:
    with LOCK:
        c = db()
        txns = [_row(r) for r in c.execute("SELECT * FROM txns ORDER BY created DESC LIMIT ?", (int(limit),)).fetchall()]
        bal = c.execute("SELECT account, bucket, SUM(amount) s FROM entries GROUP BY account, bucket").fetchall()
        counts = dict(c.execute("SELECT status, COUNT(*) FROM txns WHERE kind='purchase' GROUP BY status").fetchall())
        refunded = c.execute("SELECT COUNT(DISTINCT ref) FROM txns WHERE kind='refund'").fetchone()[0]
    # a refunded purchase stays 'applied' in the chain (history is append-only), but it is no longer a live confirmation
    counts["refunded"] = refunded
    counts["applied"] = max(0, counts.get("applied", 0) - refunded)
    acc: dict = {}
    for r in bal:
        acc.setdefault(r["account"], {"applied": 0, "inflight": 0})[r["bucket"]] = r["s"] / 100
    return {"txns": txns, "balances": [{"account": k, **v} for k, v in sorted(acc.items())],
            "counts": counts, "chain": verify(), "units": "INR (stored as integer paise)"}


def reconcile(orders: list[dict]) -> dict:
    """Match the browser's order book against the ledger: every live order must have a txn in the matching state."""
    want = {"pending": "inflight", "confirmed": "applied", "cancelled": "void"}
    with LOCK:
        c = db()
        rows = {r["ref"]: r for r in c.execute("SELECT * FROM txns WHERE kind='purchase'").fetchall()}
        refunded = {r["ref"] for r in c.execute("SELECT ref FROM txns WHERE kind='refund'").fetchall()}
    out = {"matched": 0, "missing": [], "mismatch": [], "orphans": []}
    seen = set()
    for o in orders[:500]:
        ref, st = str(o.get("id")), str(o.get("status"))
        seen.add(ref)
        r = rows.get(ref)
        if not r:
            out["missing"].append(ref); continue
        ok = r["status"] == want.get(st) or (st == "cancelled" and ref in refunded)
        exp_amt = _paise(o["total"]) if o.get("total") else r["amount"]
        if ok and r["amount"] == exp_amt:
            out["matched"] += 1
        else:
            out["mismatch"].append({"ref": ref, "order": st, "ledger": r["status"]})
    out["orphans"] = [k for k in rows if k not in seen][:50]
    return out
