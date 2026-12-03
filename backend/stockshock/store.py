"""One small SQLite file for the v9 state that must survive a refresh: the notification outbox and the ledger.
Location: $STOCKSHOCK_DB or backend/var/stockshock.db."""
from __future__ import annotations

import os
import sqlite3
import threading

_PATH = os.environ.get("STOCKSHOCK_DB") or os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "var", "stockshock.db")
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
