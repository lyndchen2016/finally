"""Market data API routes."""

from fastapi import APIRouter, HTTPException

from app.market.cache import PriceCache

router = APIRouter(prefix="/api", tags=["market"])

# Injected at startup from main.py
price_cache: PriceCache | None = None


def init(cache: PriceCache) -> None:
    """Wire the price cache into this module."""
    global price_cache
    price_cache = cache


@router.get("/prices/history/{ticker}")
async def get_price_history(ticker: str):
    """Return rolling price history for a ticker (last ~10 min, up to 1200 points)."""
    if price_cache is None:
        raise HTTPException(status_code=503, detail="Price cache not initialized")

    t = ticker.upper()
    history = price_cache.get_history(t)
    if not history:
        raise HTTPException(status_code=404, detail=f"No price data for {t}")

    return {
        "ticker": t,
        "prices": [{"price": u.price, "timestamp": u.timestamp} for u in history],
    }
