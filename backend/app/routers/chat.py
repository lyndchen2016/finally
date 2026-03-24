"""Chat API routes."""

import json
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.routers.portfolio import TradeRequest, execute_trade
from app.routers.watchlist import AddTickerRequest, add_ticker, remove_ticker
from app.services import llm as llm_service
from db.database import get_connection

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["chat"])


class ChatRequest(BaseModel):
    message: str


@router.post("/chat")
async def send_message(req: ChatRequest):
    """Send a chat message and get an AI response."""
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message is required")

    now = datetime.now(timezone.utc).isoformat()

    # Store user message
    user_msg_id = str(uuid.uuid4())
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO chat_messages (id, user_id, role, content, actions, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (user_msg_id, "default", "user", req.message.strip(), None, now),
        )
        conn.commit()

    result = await llm_service.get_llm_response(req.message.strip())

    # Auto-execute trades from LLM response
    executed_trades = []
    for trade in result.get("trades", []):
        try:
            trade_req = TradeRequest(
                ticker=trade["ticker"],
                side=trade["side"],
                quantity=trade["quantity"],
            )
            trade_result = await execute_trade(trade_req)
            executed_trades.append(trade_result)
        except HTTPException as e:
            executed_trades.append({"ticker": trade.get("ticker"), "error": e.detail})

    # Auto-execute watchlist changes
    executed_watchlist = []
    for change in result.get("watchlist_changes", []):
        try:
            ticker = change["ticker"]
            action = change["action"]
            if action == "add":
                await add_ticker(AddTickerRequest(ticker=ticker))
                executed_watchlist.append({"ticker": ticker, "action": "add", "success": True})
            elif action == "remove":
                await remove_ticker(ticker)
                executed_watchlist.append({"ticker": ticker, "action": "remove", "success": True})
        except HTTPException as e:
            executed_watchlist.append({
                "ticker": change.get("ticker"),
                "action": change.get("action"),
                "error": e.detail,
            })

    actions = {
        "trades": executed_trades,
        "watchlist_changes": executed_watchlist,
    }

    # Store assistant message
    assistant_msg_id = str(uuid.uuid4())
    now_resp = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO chat_messages (id, user_id, role, content, actions, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (assistant_msg_id, "default", "assistant", result["message"],
             json.dumps(actions), now_resp),
        )
        conn.commit()

    return {
        "id": assistant_msg_id,
        "role": "assistant",
        "content": result["message"],
        "actions": actions,
        "created_at": now_resp,
    }


@router.get("/chat/history")
async def get_chat_history():
    """Return the last 50 chat messages ordered ascending."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, role, content, actions, created_at FROM chat_messages "
            "WHERE user_id = 'default' ORDER BY created_at DESC LIMIT 50"
        ).fetchall()

    messages = []
    for row in reversed(rows):  # Reverse to get ascending order
        actions = None
        if row["actions"]:
            try:
                actions = json.loads(row["actions"])
            except json.JSONDecodeError:
                actions = None
        messages.append({
            "id": row["id"],
            "role": row["role"],
            "content": row["content"],
            "actions": actions,
            "created_at": row["created_at"],
        })

    return {"messages": messages}
