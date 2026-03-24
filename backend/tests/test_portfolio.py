"""Tests for portfolio API routes: GET /api/portfolio, POST /api/portfolio/trade."""


class TestGetPortfolio:
    def test_initial_state(self, client):
        resp = client.get("/api/portfolio")
        assert resp.status_code == 200
        data = resp.json()
        assert data["cash_balance"] == 10000.0
        assert data["equity_value"] == 0.0
        assert data["total_value"] == 10000.0
        assert data["positions"] == []

    def test_response_shape(self, client):
        resp = client.get("/api/portfolio")
        data = resp.json()
        assert set(data.keys()) == {"cash_balance", "equity_value", "total_value", "positions"}


class TestBuyShares:
    def test_cash_decreases(self, client):
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        assert resp.status_code == 200
        # AAPL = $190 → remaining cash = $9810
        assert resp.json()["cash_balance"] == 9810.0

    def test_position_created(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 2})
        positions = client.get("/api/portfolio").json()["positions"]
        assert len(positions) == 1
        pos = positions[0]
        assert pos["ticker"] == "AAPL"
        assert pos["quantity"] == 2
        assert pos["avg_cost"] == 190.0

    def test_weighted_avg_cost_on_second_buy(self, client, cache):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        cache.update("AAPL", 200.0)
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        pos = client.get("/api/portfolio").json()["positions"][0]
        assert pos["quantity"] == 2
        assert pos["avg_cost"] == 195.0  # (190 + 200) / 2

    def test_insufficient_cash_returns_400(self, client):
        # 100 × $190 = $19,000 > $10,000
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 100})
        assert resp.status_code == 400
        assert "Insufficient cash" in resp.json()["detail"]

    def test_invalid_side_returns_400(self, client):
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "hold", "quantity": 1})
        assert resp.status_code == 400

    def test_zero_quantity_returns_400(self, client):
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 0})
        assert resp.status_code == 400

    def test_negative_quantity_returns_400(self, client):
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": -5})
        assert resp.status_code == 400

    def test_unknown_ticker_returns_400(self, client):
        resp = client.post("/api/portfolio/trade", json={"ticker": "ZZZZ", "side": "buy", "quantity": 1})
        assert resp.status_code == 400

    def test_response_includes_price(self, client):
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        assert resp.json()["price"] == 190.0

    def test_multiple_positions(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        client.post("/api/portfolio/trade", json={"ticker": "GOOGL", "side": "buy", "quantity": 1})
        positions = client.get("/api/portfolio").json()["positions"]
        tickers = {p["ticker"] for p in positions}
        assert tickers == {"AAPL", "GOOGL"}


class TestSellShares:
    def test_cash_increases(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 2})
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "sell", "quantity": 1})
        assert resp.status_code == 200
        # Bought 2 at $190 = -$380; sold 1 at $190 = +$190; net cash = $9810
        assert resp.json()["cash_balance"] == 9810.0

    def test_position_quantity_decreases(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 3})
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "sell", "quantity": 1})
        pos = client.get("/api/portfolio").json()["positions"][0]
        assert pos["quantity"] == 2

    def test_sell_all_removes_from_visible_positions(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "sell", "quantity": 1})
        # Position with quantity=0 is filtered from GET /api/portfolio
        assert client.get("/api/portfolio").json()["positions"] == []

    def test_avg_cost_preserved_on_sell(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 2})
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "sell", "quantity": 1})
        pos = client.get("/api/portfolio").json()["positions"][0]
        assert pos["avg_cost"] == 190.0

    def test_insufficient_shares_returns_400(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "sell", "quantity": 5})
        assert resp.status_code == 400
        assert "Insufficient shares" in resp.json()["detail"]

    def test_sell_without_any_position_returns_400(self, client):
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "sell", "quantity": 1})
        assert resp.status_code == 400


class TestPortfolioHistory:
    def test_empty_initially(self, client):
        resp = client.get("/api/portfolio/history")
        assert resp.status_code == 200
        assert resp.json()["snapshots"] == []

    def test_snapshot_recorded_after_trade(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        snapshots = client.get("/api/portfolio/history").json()["snapshots"]
        assert len(snapshots) == 1
        assert "total_value" in snapshots[0]
        assert "recorded_at" in snapshots[0]

    def test_snapshot_value_reflects_trade(self, client):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "side": "buy", "quantity": 1})
        snapshot = client.get("/api/portfolio/history").json()["snapshots"][0]
        # Cash $9810 + 1 AAPL × $190 = $10,000
        assert snapshot["total_value"] == 10000.0
