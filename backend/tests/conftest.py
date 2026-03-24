"""Pytest configuration and shared fixtures."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.market.cache import PriceCache
from db.database import init_db


class _MockMarketSource:
    """Stub market data source that accepts add/remove calls silently."""

    async def add_ticker(self, ticker: str) -> None:
        pass

    async def remove_ticker(self, ticker: str) -> None:
        pass


@pytest.fixture
def event_loop_policy():
    """Use the default event loop policy for all async tests."""
    import asyncio

    return asyncio.DefaultEventLoopPolicy()


@pytest.fixture
def tmp_db(tmp_path, monkeypatch):
    """Create a fresh, seeded SQLite database for each test."""
    db_path = str(tmp_path / "test.db")
    monkeypatch.setenv("DB_PATH", db_path)
    init_db()
    return db_path


@pytest.fixture
def cache() -> PriceCache:
    """Price cache pre-seeded with prices for the 10 default tickers."""
    c = PriceCache()
    for ticker, price in [
        ("AAPL", 190.0),
        ("GOOGL", 175.0),
        ("MSFT", 380.0),
        ("AMZN", 190.0),
        ("TSLA", 250.0),
        ("NVDA", 850.0),
        ("META", 550.0),
        ("JPM", 210.0),
        ("V", 280.0),
        ("NFLX", 700.0),
    ]:
        c.update(ticker, price)
    return c


@pytest.fixture
def client(tmp_db, cache, monkeypatch) -> TestClient:
    """TestClient wired with a fresh DB, mock LLM, and all routers."""
    from app.routers import chat as chat_router
    from app.routers import health as health_router
    from app.routers import portfolio as portfolio_router
    from app.routers import watchlist as watchlist_router
    from app.services import llm as llm_service

    monkeypatch.setenv("LLM_MOCK", "true")

    portfolio_router.init(cache)
    watchlist_router.init(cache, _MockMarketSource())
    llm_service.init(cache)

    app = FastAPI()
    app.include_router(health_router.router)
    app.include_router(portfolio_router.router)
    app.include_router(watchlist_router.router)
    app.include_router(chat_router.router)

    return TestClient(app)
