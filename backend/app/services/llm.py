"""LLM service using LiteLLM -> OpenRouter -> Cerebras."""

import json
import logging
import os

from litellm import completion
from pydantic import BaseModel

from db.database import get_connection

logger = logging.getLogger(__name__)

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}

_price_cache = None


def init(cache) -> None:
    global _price_cache
    _price_cache = cache


# --- Structured output schema ---

class TradeAction(BaseModel):
    ticker: str
    side: str
    quantity: float


class WatchlistChange(BaseModel):
    ticker: str
    action: str


class LLMResponse(BaseModel):
    message: str
    trades: list[TradeAction] = []
    watchlist_changes: list[WatchlistChange] = []


# --- Context builders ---

def _portfolio_context() -> str:
    """Build a concise portfolio summary string for the system prompt."""
    with get_connection() as conn:
        user = conn.execute(
            "SELECT cash_balance FROM users_profile WHERE id = 'default'"
        ).fetchone()
        cash = user["cash_balance"] if user else 10000.0

        pos_rows = conn.execute(
            "SELECT ticker, quantity, avg_cost FROM positions "
            "WHERE user_id = 'default' AND quantity > 0"
        ).fetchall()

        wl_rows = conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = 'default' ORDER BY added_at"
        ).fetchall()

    positions = []
    equity = 0.0
    for row in pos_rows:
        ticker = row["ticker"]
        qty = row["quantity"]
        avg_cost = row["avg_cost"]
        price = _price_cache.get_price(ticker) if _price_cache else avg_cost
        if price is None:
            price = avg_cost
        pnl = (price - avg_cost) * qty
        pnl_pct = ((price - avg_cost) / avg_cost * 100) if avg_cost > 0 else 0.0
        equity += price * qty
        positions.append(
            f"  {ticker}: {qty} shares @ avg ${avg_cost:.2f}, now ${price:.2f}, "
            f"P&L ${pnl:+.2f} ({pnl_pct:+.1f}%)"
        )

    watchlist = [row["ticker"] for row in wl_rows]
    total = cash + equity

    lines = [
        f"Portfolio value: ${total:.2f} (cash: ${cash:.2f}, equity: ${equity:.2f})",
        f"Positions ({len(positions)}):",
    ]
    lines.extend(positions if positions else ["  None"])
    lines.append(f"Watchlist: {', '.join(watchlist)}")

    # Live prices for watchlist
    if _price_cache:
        prices = []
        for t in watchlist:
            p = _price_cache.get_price(t)
            if p is not None:
                prices.append(f"{t} ${p:.2f}")
        if prices:
            lines.append(f"Live prices: {', '.join(prices)}")

    return "\n".join(lines)


def _chat_history() -> list[dict]:
    """Return the last 20 chat messages for LLM context."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT role, content FROM chat_messages "
            "WHERE user_id = 'default' ORDER BY created_at DESC LIMIT 20"
        ).fetchall()
    return [{"role": row["role"], "content": row["content"]} for row in reversed(rows)]


SYSTEM_PROMPT = """You are FinAlly, an AI trading assistant embedded in a simulated trading workstation.
You have real-time portfolio data and live market prices.

Your capabilities:
- Analyze portfolio composition, risk concentration, and P&L
- Suggest and execute trades (market orders, instant fill, fake money)
- Add or remove tickers from the watchlist
- Answer questions about positions, prices, and strategy

Rules:
- Be concise and data-driven
- Always include trades/watchlist_changes arrays (empty if none)
- Execute trades when the user asks or agrees — this is a simulation, no real money
- Validate before executing: check if user has sufficient cash (for buys) or shares (for sells)

Respond ONLY with valid JSON matching the schema:
{"message": "...", "trades": [...], "watchlist_changes": [...]}"""


# --- Mock mode ---

def _mock_response(message: str) -> dict:
    """Return deterministic mock responses for testing."""
    msg_lower = message.lower()
    if "buy" in msg_lower:
        return {
            "message": "Bought 1 share of AAPL.",
            "trades": [{"ticker": "AAPL", "side": "buy", "quantity": 1}],
            "watchlist_changes": [],
        }
    if "watch" in msg_lower:
        return {
            "message": "Added PYPL to your watchlist.",
            "trades": [],
            "watchlist_changes": [{"ticker": "PYPL", "action": "add"}],
        }
    return {
        "message": "I'm your AI trading assistant. How can I help?",
        "trades": [],
        "watchlist_changes": [],
    }


# --- Main entry point ---

async def get_llm_response(user_message: str) -> dict:
    """Return structured LLM response for a user message."""
    if os.environ.get("LLM_MOCK", "").lower() == "true":
        return _mock_response(user_message)

    portfolio = _portfolio_context()
    history = _chat_history()

    system_with_context = f"{SYSTEM_PROMPT}\n\nCurrent portfolio state:\n{portfolio}"

    messages = [{"role": "system", "content": system_with_context}]
    messages.extend(history)
    messages.append({"role": "user", "content": user_message})

    response = completion(
        model=MODEL,
        messages=messages,
        response_format=LLMResponse,
        reasoning_effort="low",
        extra_body=EXTRA_BODY,
    )
    raw = response.choices[0].message.content
    parsed = LLMResponse.model_validate_json(raw)

    return {
        "message": parsed.message,
        "trades": [t.model_dump() for t in parsed.trades],
        "watchlist_changes": [w.model_dump() for w in parsed.watchlist_changes],
    }
