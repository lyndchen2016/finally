"""SQLite database initialization and connection management."""

import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path


def get_db_path() -> Path:
    """Return the absolute path to the SQLite database file.

    Checks DB_PATH env var first, falls back to ../db/finally.db relative to backend/.
    """
    env_path = os.environ.get("DB_PATH")
    if env_path:
        return Path(env_path).resolve()
    # Default: project_root/db/finally.db (one level up from backend/)
    backend_dir = Path(__file__).resolve().parent.parent
    return backend_dir.parent / "db" / "finally.db"


def _read_schema() -> str:
    """Read the schema.sql file."""
    schema_path = Path(__file__).resolve().parent / "schema.sql"
    return schema_path.read_text()


def _tables_exist(conn: sqlite3.Connection) -> bool:
    """Check if the schema tables already exist."""
    cursor = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='users_profile'"
    )
    return cursor.fetchone() is not None


DEFAULT_TICKERS = ["AAPL", "GOOGL", "MSFT", "AMZN", "TSLA", "NVDA", "META", "JPM", "V", "NFLX"]


def _seed_data(conn: sqlite3.Connection) -> None:
    """Insert default user profile and watchlist entries."""
    now = datetime.now(timezone.utc).isoformat()

    # Seed default user (ignore if already exists)
    conn.execute(
        "INSERT OR IGNORE INTO users_profile (id, cash_balance, created_at) VALUES (?, ?, ?)",
        ("default", 10000.0, now),
    )

    # Seed default watchlist
    for ticker in DEFAULT_TICKERS:
        conn.execute(
            "INSERT OR IGNORE INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
            (str(uuid.uuid4()), "default", ticker, now),
        )

    conn.commit()


def init_db(db_path: Path | None = None) -> None:
    """Create schema and seed data if tables don't exist.

    Safe to call multiple times (idempotent).
    """
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(path))
    try:
        if not _tables_exist(conn):
            schema = _read_schema()
            conn.executescript(schema)
            _seed_data(conn)
        else:
            # Tables exist but seed data might be missing (e.g. empty DB file with schema)
            cursor = conn.execute("SELECT COUNT(*) FROM users_profile WHERE id = 'default'")
            if cursor.fetchone()[0] == 0:
                _seed_data(conn)
    finally:
        conn.close()


@contextmanager
def get_connection(db_path: Path | None = None):
    """Context manager yielding a sqlite3 Connection with row_factory set."""
    path = db_path or get_db_path()
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
    finally:
        conn.close()
