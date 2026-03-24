# Review

## Findings

1. High: Removing a watchlist ticker breaks pricing for open positions.
   `backend/app/routers/watchlist.py:83-99` always calls `market_source.remove_ticker()` when a symbol leaves the watchlist. In the simulator path that also evicts the quote from the cache (`backend/app/market/simulator.py:251-255`). The rest of the portfolio flow still requires a live cached price: sells are rejected when no price is available (`backend/app/routers/portfolio.py:84-87`), trade snapshots skip unpriced positions (`backend/app/routers/portfolio.py:195-198`), and the background snapshot loop does the same (`backend/app/main.py:46-50`). If a user removes a symbol they still hold, they can no longer sell it and portfolio value/history understates the account until the ticker is added back.

2. Medium: Chat requests block the FastAPI worker while waiting on the LLM.
   `backend/app/services/llm.py:158-178` is declared `async`, but it calls synchronous `litellm.completion(...)` directly. Under Uvicorn that blocks the event loop during network I/O to OpenRouter, so one slow chat request can delay unrelated API requests and SSE price streaming. This should use LiteLLM's async API or an explicit thread offload.

3. Medium: The initial chart history is plotted with the wrong time unit.
   `backend/app/market/models.py:16` and `backend/app/routers/market.py:30-32` expose price history timestamps as Unix seconds. `frontend/src/components/MainChart.tsx:96-100` treats those values like date strings and runs them through `new Date(...)`, which interprets numeric input as milliseconds. The backfilled history therefore lands near January 1970, while live SSE updates use seconds directly at `frontend/src/components/MainChart.tsx:116-123`, stretching the chart across the wrong time range.

4. Medium: The Dockerized Playwright setup points tests at the wrong host.
   `test/docker-compose.test.yml:16-27` sets `BASE_URL=http://app:8000` for the Playwright container, but `test/playwright.config.ts:7-10` hardcodes `baseURL: "http://localhost:8000"` and never reads the environment variable. Inside that container, `localhost:8000` is not the app service, so the documented compose-based E2E run will fail before it can exercise the UI.

## Validation

- `node frontend/node_modules/typescript/bin/tsc --noEmit -p frontend/tsconfig.json` completed successfully.
- `uv run pytest tests/market/test_cache.py -q` passed after redirecting `UV_CACHE_DIR` into a writable temp directory.
- `uv run pytest tests/test_database.py -q` did not produce a reliable signal in this sandbox because pytest could not create its temp directories without additional path overrides.
