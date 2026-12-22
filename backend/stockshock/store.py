"""One small SQLite file for the v9 state that must survive a refresh: the notification outbox and the ledger.
Location: $STOCKSHOCK_DB, else backend/var/stockshock.db, else (where the app folder is read-only, as on Vercel)
a copy of that seed file in the temp folder, so the app starts with the same sample ledger and keeps working."""
from __future__ import annotations

import os
import shutil
import sqlite3
import tempfile
import threading

_SEED = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "var", "stockshock.db")


def _writable(folder: str) -> bool:
    try:
        os.makedirs(folder, exist_ok=True)
        probe = os.path.join(folder, f".w{os.getpid()}")
        with open(probe, "w") as f:
            f.write("ok")
        os.remove(probe)
        return True
    except OSError:
        return False


def _pick_path() -> str:
    if os.environ.get("STOCKSHOCK_DB"):
        return os.environ["STOCKSHOCK_DB"]
    if not os.environ.get("VERCEL") and _writable(os.path.dirname(_SEED)):
        return _SEED
    # read-only deploy (Vercel): /tmp is the only writable place; it lasts as long as the instance does
    path = os.path.join(tempfile.gettempdir(), "stockshock.db")
    if not os.path.exists(path) and os.path.exists(_SEED):
        try:
            src = sqlite3.connect(f"file:{_SEED}?mode=ro", uri=True)
            dst = sqlite3.connect(path)
            src.backup(dst)   # a consistent copy, even if the seed has a WAL beside it
            dst.close(); src.close()
        except sqlite3.Error:
            shutil.copyfile(_SEED, path)
    return path


_PATH = _pick_path()
LOCK = threading.RLock()
_CONN: sqlite3.Connection | None = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, channel TEXT NOT NULL, target TEXT, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','retrying','dead','skipped_no_keys','blocked')),
  attempts INTEGER NOT NULL DEFAULT 0, next_at REAL NOT NULL DEFAULT 0, last_error TEXT, created REAL NOT NULL, delivered REAL);
CREATE TABLE IF NOT EXISTS txns (
  id TEXT PRIMARY KEY, idem TEXT UNIQUE NOT NULL, ref TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('purchase','refund')),
  source TEXT NOT NULL, destination TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL CHECK (status IN ('inflight','applied','void')), parent TEXT, meta TEXT, created REAL NOT NULL, updated REAL NOT NULL);
CREATE TABLE IF NOT EXISTS entries (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, txn TEXT NOT NULL, action TEXT NOT NULL, account TEXT NOT NULL,
  amount INTEGER NOT NULL, bucket TEXT NOT NULL CHECK (bucket IN ('applied','inflight')), at REAL NOT NULL,
  prev TEXT NOT NULL, hash TEXT NOT NULL);
-- the database is the final authority on the lifecycle: only legal transitions, ever
CREATE TRIGGER IF NOT EXISTS txn_lifecycle BEFORE UPDATE OF status ON txns
WHEN NOT ((OLD.status='inflight' AND NEW.status IN ('applied','void')) OR OLD.status = NEW.status)
BEGIN SELECT RAISE(ABORT, 'illegal ledger transition'); END;
CREATE TRIGGER IF NOT EXISTS entries_append_only_u BEFORE UPDATE ON entries BEGIN SELECT RAISE(ABORT, 'ledger entries are append-only'); END;
CREATE TRIGGER IF NOT EXISTS entries_append_only_d BEFORE DELETE ON entries BEGIN SELECT RAISE(ABORT, 'ledger entries are append-only'); END;
"""


def db() -> sqlite3.Connection:
    global _CONN
    with LOCK:
        if _CONN is None:
            os.makedirs(os.path.dirname(_PATH), exist_ok=True)
            _CONN = sqlite3.connect(_PATH, check_same_thread=False, isolation_level=None)
            _CONN.row_factory = sqlite3.Row
            _CONN.execute("PRAGMA journal_mode=WAL")
            _CONN.executescript(SCHEMA)
        return _CONN
