"""FinAlly FastAPI application entry point."""

import asyncio
import logging
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone, timedelta
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.market import PriceCache, create_market_data_source, create_stream_router
from app.routers import health, market, portfolio, watchlist, chat
from app.services import llm as llm_service
from db.database import init_db, get_connection

logger = logging.getLogger(__name__)

# Load .env from project root
_project_root = Path(__file__).resolve().parent.parent.parent
load_dotenv(_project_root / ".env")

# Shared state
price_cache = PriceCache()
market_source = create_market_data_source(price_cache)


async def _snapshot_loop():
    """Record portfolio snapshots every 30 seconds and purge old ones."""
    while True:
        await asyncio.sleep(30)
        try:
            with get_connection() as conn:
                user = conn.execute(
                    "SELECT cash_balance FROM users_profile WHERE id = 'default'"
                ).fetchone()
                cash = user["cash_balance"] if user else 10000.0

                rows = conn.execute(
                    "SELECT ticker, quantity FROM positions "
                    "WHERE user_id = 'default' AND quantity > 0"
                ).fetchall()

                equity = 0.0
                for row in rows:
                    p = price_cache.get_price(row["ticker"])
                    if p is not None:
                        equity += p * row["quantity"]

                total = round(cash + equity, 2)
                now = datetime.now(timezone.utc).isoformat()

                conn.execute(
                    "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at) "
                    "VALUES (?, ?, ?, ?)",
                    (str(uuid.uuid4()), "default", total, now),
                )

                # Purge snapshots older than 7 days
                cutoff = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
                conn.execute(
                    "DELETE FROM portfolio_snapshots WHERE recorded_at < ?", (cutoff,)
                )

                conn.commit()
        except Exception:
            logger.exception("Error in snapshot loop")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown lifecycle."""
    # Initialize database
    init_db()

    # Load watchlist tickers from DB
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = 'default'"
        ).fetchall()
    tickers = [row["ticker"] for row in rows]

    # Start market data
    await market_source.start(tickers)

    # Wire shared state into routers and services
    market.init(price_cache)
    portfolio.init(price_cache)
    watchlist.init(price_cache, market_source)
    llm_service.init(price_cache)

    # Start background snapshot task
    snapshot_task = asyncio.create_task(_snapshot_loop())

    logger.info("FinAlly backend started with %d tickers", len(tickers))
    yield

    # Shutdown
    snapshot_task.cancel()
    try:
        await snapshot_task
    except asyncio.CancelledError:
        pass
    await market_source.stop()
    logger.info("FinAlly backend stopped")


app = FastAPI(title="FinAlly", lifespan=lifespan)

# Include routers
app.include_router(health.router)
app.include_router(market.router)
app.include_router(portfolio.router)
app.include_router(watchlist.router)
app.include_router(chat.router)

# SSE streaming router (factory-created with price cache)
stream_router = create_stream_router(price_cache)
app.include_router(stream_router)

# Mount frontend static files (if built)
_frontend_out = _project_root / "frontend" / "out"
if _frontend_out.is_dir():
    app.mount("/", StaticFiles(directory=str(_frontend_out), html=True), name="frontend")
