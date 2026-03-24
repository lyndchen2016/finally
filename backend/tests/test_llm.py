"""Tests for LLM service: mock mode responses and structured output schema."""

import pytest

from app.services.llm import LLMResponse, _mock_response


class TestMockResponse:
    def test_default_returns_greeting(self):
        result = _mock_response("hello")
        assert "AI trading assistant" in result["message"]
        assert result["trades"] == []
        assert result["watchlist_changes"] == []

    def test_buy_keyword_triggers_aapl_trade(self):
        result = _mock_response("buy something")
        assert len(result["trades"]) == 1
        trade = result["trades"][0]
        assert trade["ticker"] == "AAPL"
        assert trade["side"] == "buy"
        assert trade["quantity"] == 1

    def test_watch_keyword_triggers_pypl_watchlist(self):
        result = _mock_response("watch PYPL")
        assert len(result["watchlist_changes"]) == 1
        change = result["watchlist_changes"][0]
        assert change["ticker"] == "PYPL"
        assert change["action"] == "add"

    def test_buy_case_insensitive(self):
        result = _mock_response("BUY 5 shares of AAPL")
        assert len(result["trades"]) == 1

    def test_watch_case_insensitive(self):
        result = _mock_response("WATCH TSLA")
        assert len(result["watchlist_changes"]) == 1

    def test_buy_checked_before_watch(self):
        # Message contains both "buy" and "watch": buy branch should win
        result = _mock_response("buy and watch something")
        assert len(result["trades"]) == 1
        assert result["watchlist_changes"] == []

    def test_unrelated_message_returns_default(self):
        result = _mock_response("What is my portfolio value?")
        assert result["trades"] == []
        assert result["watchlist_changes"] == []
        assert result["message"]


class TestLLMResponseSchema:
    def test_validates_full_payload(self):
        parsed = LLMResponse.model_validate({
            "message": "Done.",
            "trades": [{"ticker": "AAPL", "side": "buy", "quantity": 5}],
            "watchlist_changes": [{"ticker": "PYPL", "action": "add"}],
        })
        assert parsed.message == "Done."
        assert len(parsed.trades) == 1
        assert len(parsed.watchlist_changes) == 1

    def test_defaults_to_empty_arrays_when_omitted(self):
        parsed = LLMResponse.model_validate({"message": "Hello"})
        assert parsed.trades == []
        assert parsed.watchlist_changes == []

    def test_parses_json_string(self):
        import json

        raw = json.dumps({"message": "ok", "trades": [], "watchlist_changes": []})
        parsed = LLMResponse.model_validate_json(raw)
        assert parsed.message == "ok"

    def test_trade_action_fields(self):
        parsed = LLMResponse.model_validate({
            "message": "Bought.",
            "trades": [{"ticker": "MSFT", "side": "sell", "quantity": 3.5}],
            "watchlist_changes": [],
        })
        trade = parsed.trades[0]
        assert trade.ticker == "MSFT"
        assert trade.side == "sell"
        assert trade.quantity == 3.5


@pytest.mark.asyncio
async def test_get_llm_response_returns_dict(tmp_db, cache, monkeypatch):
    """get_llm_response() in mock mode returns a properly shaped dict."""
    from app.services import llm as llm_service

    monkeypatch.setenv("LLM_MOCK", "true")
    llm_service.init(cache)

    result = await llm_service.get_llm_response("hello")
    assert isinstance(result, dict)
    assert "message" in result
    assert "trades" in result
    assert "watchlist_changes" in result


@pytest.mark.asyncio
async def test_get_llm_response_buy_returns_trade(tmp_db, cache, monkeypatch):
    from app.services import llm as llm_service

    monkeypatch.setenv("LLM_MOCK", "true")
    llm_service.init(cache)

    result = await llm_service.get_llm_response("buy now")
    assert len(result["trades"]) == 1
    assert result["trades"][0]["ticker"] == "AAPL"
