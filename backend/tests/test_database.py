"""Tests for database initialization, schema, and seed data."""

import sqlite3
from pathlib import Path

import pytest

from db.database import DEFAULT_TICKERS, get_connection, get_db_path, init_db


@pytest.fixture
def tmp_db(tmp_path):
    """Return a temporary database path."""
    return tmp_path / "test.db"


class TestGetDbPath:
    def test_default_path(self):
        path = get_db_path()
        assert path.name == "finally.db"
        assert path.parent.name == "db"

    def test_env_override(self, tmp_path, monkeypatch):
        custom = tmp_path / "custom.db"
        monkeypatch.setenv("DB_PATH", str(custom))
        assert get_db_path() == custom.resolve()


class TestInitDb:
    def test_creates_tables(self, tmp_db):
        init_db(tmp_db)
        conn = sqlite3.connect(str(tmp_db))
        cursor = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        )
        tables = sorted(row[0] for row in cursor.fetchall())
        conn.close()
        expected = sorted([
            "chat_messages",
            "portfolio_snapshots",
            "positions",
            "trades",
            "users_profile",
            "watchlist",
        ])
        assert tables == expected

    def test_seeds_default_user(self, tmp_db):
        init_db(tmp_db)
        conn = sqlite3.connect(str(tmp_db))
        cursor = conn.execute("SELECT id, cash_balance FROM users_profile WHERE id = 'default'")
        row = cursor.fetchone()
        conn.close()
        assert row is not None
        assert row[0] == "default"
        assert row[1] == 10000.0

    def test_seeds_watchlist(self, tmp_db):
        init_db(tmp_db)
        conn = sqlite3.connect(str(tmp_db))
        cursor = conn.execute("SELECT ticker FROM watchlist WHERE user_id = 'default' ORDER BY ticker")
        tickers = [row[0] for row in cursor.fetchall()]
        conn.close()
        assert tickers == sorted(DEFAULT_TICKERS)

    def test_idempotent(self, tmp_db):
        init_db(tmp_db)
        init_db(tmp_db)  # second call should not fail or duplicate
        conn = sqlite3.connect(str(tmp_db))
        cursor = conn.execute("SELECT COUNT(*) FROM users_profile")
        assert cursor.fetchone()[0] == 1
        cursor = conn.execute("SELECT COUNT(*) FROM watchlist")
        assert cursor.fetchone()[0] == len(DEFAULT_TICKERS)
        conn.close()

    def test_creates_parent_dirs(self, tmp_path):
        deep_path = tmp_path / "a" / "b" / "test.db"
        init_db(deep_path)
        assert deep_path.exists()


class TestGetConnection:
    def test_returns_connection(self, tmp_db):
        init_db(tmp_db)
        with get_connection(tmp_db) as conn:
            assert isinstance(conn, sqlite3.Connection)

    def test_row_factory(self, tmp_db):
        init_db(tmp_db)
        with get_connection(tmp_db) as conn:
            cursor = conn.execute("SELECT id, cash_balance FROM users_profile LIMIT 1")
            row = cursor.fetchone()
            assert row["id"] == "default"
            assert row["cash_balance"] == 10000.0

    def test_connection_closed_after_context(self, tmp_db):
        init_db(tmp_db)
        with get_connection(tmp_db) as conn:
            pass
        # Connection should be closed - attempting to use it should raise
        with pytest.raises(sqlite3.ProgrammingError):
            conn.execute("SELECT 1")

    def test_trades_check_constraint(self, tmp_db):
        """Verify the side CHECK constraint works."""
        init_db(tmp_db)
        with get_connection(tmp_db) as conn:
            with pytest.raises(sqlite3.IntegrityError):
                conn.execute(
                    "INSERT INTO trades (id, ticker, side, quantity, price, executed_at) "
                    "VALUES ('t1', 'AAPL', 'invalid', 1, 100.0, '2026-01-01T00:00:00Z')"
                )
