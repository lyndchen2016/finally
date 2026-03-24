"""Portfolio API routes."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.market.cache import PriceCache
from db.database import get_connection

router = APIRouter(prefix="/api", tags=["portfolio"])

price_cache: PriceCache | None = None


def init(cache: PriceCache) -> None:
    global price_cache
    price_cache = cache


class TradeRequest(BaseModel):
    ticker: str
    side: str  # "buy" or "sell"
    quantity: float


@router.get("/portfolio")
async def get_portfolio():
    """Return current positions, cash balance, total value, unrealized P&L."""
    with get_connection() as conn:
        user = conn.execute(
            "SELECT cash_balance FROM users_profile WHERE id = 'default'"
        ).fetchone()
        cash = user["cash_balance"] if user else 10000.0

        rows = conn.execute(
            "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = 'default' AND quantity > 0"
        ).fetchall()

    positions = []
    equity_value = 0.0
    for row in rows:
        ticker = row["ticker"]
        qty = row["quantity"]
        avg_cost = row["avg_cost"]
        current_price = price_cache.get_price(ticker) if price_cache else avg_cost
        if current_price is None:
            current_price = avg_cost

        unrealized_pnl = (current_price - avg_cost) * qty
        pnl_pct = ((current_price - avg_cost) / avg_cost * 100) if avg_cost > 0 else 0.0
        equity_value += current_price * qty

        positions.append({
            "ticker": ticker,
            "quantity": qty,
            "avg_cost": round(avg_cost, 2),
            "current_price": round(current_price, 2),
            "unrealized_pnl": round(unrealized_pnl, 2),
            "pnl_pct": round(pnl_pct, 2),
        })

    return {
        "cash_balance": round(cash, 2),
        "equity_value": round(equity_value, 2),
        "total_value": round(cash + equity_value, 2),
        "positions": positions,
    }


@router.post("/portfolio/trade")
async def execute_trade(req: TradeRequest):
    """Execute a market order at current price."""
    ticker = req.ticker.upper().strip()
    side = req.side.lower().strip()
    quantity = req.quantity

    if side not in ("buy", "sell"):
        raise HTTPException(status_code=400, detail="Side must be 'buy' or 'sell'")
    if quantity <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be positive")

    # Get current price
    current_price = price_cache.get_price(ticker) if price_cache else None
    if current_price is None:
        raise HTTPException(status_code=400, detail=f"No price available for {ticker}")

    now = datetime.now(timezone.utc).isoformat()

    with get_connection() as conn:
        user = conn.execute(
            "SELECT cash_balance FROM users_profile WHERE id = 'default'"
        ).fetchone()
        cash = user["cash_balance"] if user else 10000.0

        position = conn.execute(
            "SELECT quantity, avg_cost FROM positions WHERE user_id = 'default' AND ticker = ?",
            (ticker,),
        ).fetchone()

        current_qty = position["quantity"] if position else 0.0
        current_avg_cost = position["avg_cost"] if position else 0.0

        if side == "buy":
            total_cost = current_price * quantity
            if total_cost > cash:
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient cash. Need ${total_cost:.2f}, have ${cash:.2f}",
                )
            new_cash = cash - total_cost
            new_qty = current_qty + quantity
            # Weighted average cost
            new_avg_cost = (
                (current_avg_cost * current_qty + current_price * quantity) / new_qty
            )
        else:  # sell
            if quantity > current_qty:
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient shares. Have {current_qty}, trying to sell {quantity}",
                )
            proceeds = current_price * quantity
            new_cash = cash + proceeds
            new_qty = current_qty - quantity
            new_avg_cost = current_avg_cost  # avg cost stays on sell

        # Update cash
        conn.execute(
            "UPDATE users_profile SET cash_balance = ? WHERE id = 'default'",
            (new_cash,),
        )

        # Update or insert position
        if position:
            conn.execute(
                "UPDATE positions SET quantity = ?, avg_cost = ?, updated_at = ? "
                "WHERE user_id = 'default' AND ticker = ?",
                (new_qty, new_avg_cost, now, ticker),
            )
        else:
            conn.execute(
                "INSERT INTO positions (id, user_id, ticker, quantity, avg_cost, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), "default", ticker, new_qty, new_avg_cost, now),
            )

        # Record trade
        conn.execute(
            "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), "default", ticker, side, quantity, current_price, now),
        )

        # Record portfolio snapshot immediately after trade
        _record_snapshot(conn, new_cash)

        conn.commit()

    return {
        "ticker": ticker,
        "side": side,
        "quantity": quantity,
        "price": round(current_price, 2),
        "cash_balance": round(new_cash, 2),
    }


@router.get("/portfolio/history")
async def get_portfolio_history():
    """Return portfolio value snapshots over time."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT total_value, recorded_at FROM portfolio_snapshots "
            "WHERE user_id = 'default' ORDER BY recorded_at ASC"
        ).fetchall()

    return {
        "snapshots": [
            {"total_value": row["total_value"], "recorded_at": row["recorded_at"]}
            for row in rows
        ]
    }


def _record_snapshot(conn, cash_balance: float) -> None:
    """Insert a portfolio snapshot row. Assumes caller holds the connection."""
    # Compute equity from positions
    rows = conn.execute(
        "SELECT ticker, quantity FROM positions WHERE user_id = 'default' AND quantity > 0"
    ).fetchall()

    equity = 0.0
    for row in rows:
        p = price_cache.get_price(row["ticker"]) if price_cache else None
        if p is not None:
            equity += p * row["quantity"]

    total = cash_balance + equity
    now = datetime.now(timezone.utc).isoformat()
    conn.execute(
        "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at) VALUES (?, ?, ?, ?)",
        (str(uuid.uuid4()), "default", round(total, 2), now),
    )
