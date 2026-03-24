"""Tests for chat API routes: POST /api/chat, GET /api/chat/history."""


class TestSendMessage:
    def test_basic_message_returns_assistant_response(self, client):
        resp = client.post("/api/chat", json={"message": "hello"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["role"] == "assistant"
        assert "AI trading assistant" in data["content"]

    def test_response_shape(self, client):
        resp = client.post("/api/chat", json={"message": "hello"})
        data = resp.json()
        assert set(data.keys()) >= {"id", "role", "content", "actions", "created_at"}

    def test_empty_message_returns_400(self, client):
        resp = client.post("/api/chat", json={"message": ""})
        assert resp.status_code == 400

    def test_whitespace_only_message_returns_400(self, client):
        resp = client.post("/api/chat", json={"message": "   "})
        assert resp.status_code == 400

    def test_buy_message_auto_executes_trade(self, client):
        resp = client.post("/api/chat", json={"message": "buy something"})
        assert resp.status_code == 200
        trades = resp.json()["actions"]["trades"]
        assert len(trades) == 1
        assert trades[0]["ticker"] == "AAPL"

    def test_buy_message_reduces_cash(self, client):
        client.post("/api/chat", json={"message": "buy something"})
        cash = client.get("/api/portfolio").json()["cash_balance"]
        assert cash < 10000.0

    def test_watch_message_adds_to_watchlist(self, client):
        resp = client.post("/api/chat", json={"message": "watch PYPL"})
        assert resp.status_code == 200
        changes = resp.json()["actions"]["watchlist_changes"]
        assert len(changes) == 1
        assert changes[0]["ticker"] == "PYPL"

    def test_watch_message_ticker_visible_in_watchlist(self, client):
        client.post("/api/chat", json={"message": "watch PYPL"})
        tickers = [i["ticker"] for i in client.get("/api/watchlist").json()["watchlist"]]
        assert "PYPL" in tickers

    def test_failed_trade_returned_inline_not_500(self, client):
        # Drain cash: 52 × $190 = $9,880; remaining $120 < $190 for next buy
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 52})
        resp = client.post("/api/chat", json={"message": "buy something"})
        assert resp.status_code == 200
        trades = resp.json()["actions"]["trades"]
        assert len(trades) == 1
        assert "error" in trades[0]

    def test_actions_key_always_present(self, client):
        resp = client.post("/api/chat", json={"message": "hello"})
        actions = resp.json()["actions"]
        assert "trades" in actions
        assert "watchlist_changes" in actions


class TestChatHistory:
    def test_empty_history_initially(self, client):
        resp = client.get("/api/chat/history")
        assert resp.status_code == 200
        assert resp.json()["messages"] == []

    def test_message_stored_after_send(self, client):
        client.post("/api/chat", json={"message": "hello"})
        messages = client.get("/api/chat/history").json()["messages"]
        # 1 user message + 1 assistant message
        assert len(messages) == 2

    def test_user_and_assistant_roles_present(self, client):
        client.post("/api/chat", json={"message": "hello"})
        roles = {m["role"] for m in client.get("/api/chat/history").json()["messages"]}
        assert roles == {"user", "assistant"}

    def test_history_message_shape(self, client):
        client.post("/api/chat", json={"message": "hello"})
        msg = client.get("/api/chat/history").json()["messages"][0]
        assert set(msg.keys()) >= {"id", "role", "content", "actions", "created_at"}

    def test_multiple_conversations_accumulate(self, client):
        client.post("/api/chat", json={"message": "first"})
        client.post("/api/chat", json={"message": "second"})
        messages = client.get("/api/chat/history").json()["messages"]
        assert len(messages) == 4  # 2 user + 2 assistant

    def test_assistant_actions_stored_and_returned(self, client):
        client.post("/api/chat", json={"message": "buy something"})
        messages = client.get("/api/chat/history").json()["messages"]
        assistant_msg = next(m for m in messages if m["role"] == "assistant")
        assert assistant_msg["actions"] is not None
        assert "trades" in assistant_msg["actions"]
