# Change Review

## Findings

1. High: Removing a ticker from the watchlist also drops the live price feed for held positions, so valuation becomes stale and sells can fail.

   `backend/app/routers/watchlist.py:97-99` always unsubscribes the market source when a symbol leaves the watchlist. The portfolio code still depends on the shared cache for valuation and order execution (`backend/app/routers/portfolio.py:47-49`, `backend/app/routers/portfolio.py:85-87`, `backend/app/routers/portfolio.py:196-198`), and startup only subscribes watchlist tickers (`backend/app/main.py:78-86`). If the user still owns shares after removing a symbol from the watchlist, `/api/portfolio` falls back to `avg_cost`, background snapshots undercount equity, and a later sell can fail with `No price available for <ticker>`.

2. High: The backend returns Unix-second history timestamps, but the chart parses them like date strings or millisecond epochs and plots the initial history in 1970.

   `backend/app/market/models.py:16` defines `PriceUpdate.timestamp` as Unix seconds, and `backend/app/routers/market.py:30-32` returns that value unchanged. `frontend/src/components/MainChart.tsx:96-100` then feeds each timestamp through `new Date(p.timestamp)`, which interprets `1710000000` as milliseconds. Repro: `new Date(1710000000).toISOString()` yields `1970-01-20T19:00:00.000Z`. The initial history therefore lands decades too early, and the time axis is wrong until live updates arrive.

3. Medium: The watchlist `DAY%` column is not daily performance; it resets whenever this browser first sees a symbol.

   `frontend/src/hooks/usePriceStream.ts:34-38` records `openPrices` from the first SSE update received by the client. `frontend/src/components/Watchlist.tsx:88-89` and `frontend/src/components/Watchlist.tsx:257` use that client-local baseline and label the result as `DAY%`. After a refresh or reconnect, the baseline changes, so the UI is showing since-tab-open change rather than session change.

4. Medium: `init_db()` is not actually idempotent for partially initialized databases.

   `backend/db/database.py:30-35` uses the existence of `users_profile` as the only schema sentinel. In `backend/db/database.py:71-79`, that causes `init_db()` to skip `schema.sql` and call `_seed_data()`, which unconditionally inserts into `watchlist` (`backend/db/database.py:41-58`). A direct repro with a SQLite file containing only `users_profile` raises `OperationalError: no such table: watchlist`.

## Notes

I reviewed both tracked and untracked files in the working tree relative to `HEAD`, including the new backend, frontend, Docker, and DB files.

I did not run the full test suite in this sandbox. The timestamp issue and the partial-schema `init_db()` failure were reproduced directly; the other findings are from static inspection of the changed code paths.
