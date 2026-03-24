"""Watchlist API routes."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.market.cache import PriceCache
from app.market.interface import MarketDataSource
from db.database import get_connection

router = APIRouter(prefix="/api", tags=["watchlist"])

price_cache: PriceCache | None = None
market_source: MarketDataSource | None = None


def init(cache: PriceCache, source: MarketDataSource) -> None:
    global price_cache, market_source
    price_cache = cache
    market_source = source


class AddTickerRequest(BaseModel):
    ticker: str


@router.get("/watchlist")
async def get_watchlist():
    """Return all watchlist entries with latest prices."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT ticker, added_at FROM watchlist WHERE user_id = 'default' ORDER BY added_at"
        ).fetchall()

    items = []
    for row in rows:
        ticker = row["ticker"]
        update = price_cache.get(ticker) if price_cache else None
        items.append({
            "ticker": ticker,
            "added_at": row["added_at"],
            "price": update.price if update else None,
            "previous_price": update.previous_price if update else None,
            "change_direction": update.direction if update else None,
            "change_percent": update.change_percent if update else None,
        })

    return {"watchlist": items}


@router.post("/watchlist", status_code=201)
async def add_ticker(req: AddTickerRequest):
    """Add a ticker to the watchlist."""
    ticker = req.ticker.upper().strip()
    if not ticker:
        raise HTTPException(status_code=400, detail="Ticker is required")

    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        # Check for duplicate
        existing = conn.execute(
            "SELECT id FROM watchlist WHERE user_id = 'default' AND ticker = ?",
            (ticker,),
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail=f"{ticker} already in watchlist")

        conn.execute(
            "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
            (str(uuid.uuid4()), "default", ticker, now),
        )
        conn.commit()

    # Start tracking in market data source
    if market_source:
        await market_source.add_ticker(ticker)

    return {"ticker": ticker, "added_at": now}


@router.delete("/watchlist/{ticker}")
async def remove_ticker(ticker: str):
    """Remove a ticker from the watchlist."""
    ticker = ticker.upper().strip()
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM watchlist WHERE user_id = 'default' AND ticker = ?",
            (ticker,),
        )
        conn.commit()

    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail=f"{ticker} not in watchlist")

    # Stop tracking in market data source
    if market_source:
        await market_source.remove_ticker(ticker)

    return {"ticker": ticker, "removed": True}
