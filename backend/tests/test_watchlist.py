"""Tests for watchlist API routes: GET/POST /api/watchlist, DELETE /api/watchlist/{ticker}."""


class TestGetWatchlist:
    def test_returns_default_tickers(self, client):
        resp = client.get("/api/watchlist")
        assert resp.status_code == 200
        tickers = [item["ticker"] for item in resp.json()["watchlist"]]
        assert len(tickers) == 10
        for expected in ["AAPL", "GOOGL", "MSFT", "TSLA", "NVDA"]:
            assert expected in tickers

    def test_response_shape(self, client):
        resp = client.get("/api/watchlist")
        assert "watchlist" in resp.json()
        item = resp.json()["watchlist"][0]
        assert "ticker" in item
        assert "added_at" in item
        assert "price" in item

    def test_price_populated_from_cache(self, client):
        resp = client.get("/api/watchlist")
        aapl = next(i for i in resp.json()["watchlist"] if i["ticker"] == "AAPL")
        assert aapl["price"] == 190.0


class TestAddTicker:
    def test_add_new_ticker(self, client):
        resp = client.post("/api/watchlist", json={"ticker": "PYPL"})
        assert resp.status_code == 201
        assert resp.json()["ticker"] == "PYPL"

    def test_added_ticker_appears_in_list(self, client):
        client.post("/api/watchlist", json={"ticker": "PYPL"})
        tickers = [i["ticker"] for i in client.get("/api/watchlist").json()["watchlist"]]
        assert "PYPL" in tickers

    def test_lowercase_ticker_normalized_to_upper(self, client):
        resp = client.post("/api/watchlist", json={"ticker": "pypl"})
        assert resp.json()["ticker"] == "PYPL"

    def test_duplicate_returns_409(self, client):
        client.post("/api/watchlist", json={"ticker": "PYPL"})
        resp = client.post("/api/watchlist", json={"ticker": "PYPL"})
        assert resp.status_code == 409

    def test_existing_default_ticker_returns_409(self, client):
        resp = client.post("/api/watchlist", json={"ticker": "AAPL"})
        assert resp.status_code == 409

    def test_response_includes_added_at(self, client):
        resp = client.post("/api/watchlist", json={"ticker": "PYPL"})
        assert "added_at" in resp.json()


class TestRemoveTicker:
    def test_remove_existing_ticker(self, client):
        resp = client.delete("/api/watchlist/AAPL")
        assert resp.status_code == 200
        assert resp.json()["removed"] is True

    def test_removed_ticker_gone_from_list(self, client):
        client.delete("/api/watchlist/AAPL")
        tickers = [i["ticker"] for i in client.get("/api/watchlist").json()["watchlist"]]
        assert "AAPL" not in tickers

    def test_lowercase_ticker_normalized(self, client):
        resp = client.delete("/api/watchlist/aapl")
        assert resp.status_code == 200

    def test_nonexistent_ticker_returns_404(self, client):
        resp = client.delete("/api/watchlist/ZZZZ")
        assert resp.status_code == 404

    def test_watchlist_count_decreases(self, client):
        before = len(client.get("/api/watchlist").json()["watchlist"])
        client.delete("/api/watchlist/AAPL")
        after = len(client.get("/api/watchlist").json()["watchlist"])
        assert after == before - 1
