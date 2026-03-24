# Review

## Findings

1. High: Removing a watchlist symbol also removes live pricing for held positions.

   `backend/app/routers/watchlist.py:83-99` always unsubscribes the ticker from the market source. Portfolio valuation and trade execution still depend on that cache (`backend/app/routers/portfolio.py:47-49`, `backend/app/routers/portfolio.py:85-87`, `backend/app/routers/portfolio.py:196-198`), and startup only re-subscribes the saved watchlist (`backend/app/main.py:78-86`). If a user still owns shares after removing a symbol from the watchlist, portfolio valuation falls back to cost basis and a later sell can fail with `No price available for <ticker>`.

2. High: The container copies the frontend to a path the FastAPI app never serves.

   `Dockerfile:21-22` copies the built app into `/app/backend/static`, but `backend/app/main.py:124-126` only mounts `_project_root / "frontend" / "out"` which resolves to `/app/frontend/out` in the image. In the current container layout the SPA will not be served from `/`.

3. High: `init_db()` is not actually idempotent for partially initialized databases.

   `backend/db/database.py:30-35` treats the existence of `users_profile` as proof that the full schema exists. `init_db()` then skips `schema.sql` and goes straight to `_seed_data()` (`backend/db/database.py:61-79`), which unconditionally inserts into `watchlist` (`backend/db/database.py:41-58`). I reproduced this by creating a SQLite file that only contained `users_profile`; `init_db()` raised `OperationalError: no such table: watchlist`.

4. High: The price-history endpoint and chart client disagree on timestamp units.

   `backend/app/routers/market.py:34-38` returns `update.timestamp` as Unix seconds, but `frontend/src/components/MainChart.tsx:96-100` treats the field like a date string / millisecond timestamp via `new Date(p.timestamp)`. A value such as `1710000000` becomes `1970-01-20T19:00:00.000Z`, so the initial history point is plotted in 1970 and the chart scale is wrong as soon as live updates arrive.

5. Medium: The new Playwright suite does not match the rendered UI and contains deterministic failures.

   The connection-status test looks for `[data-testid="connection-status"]`, `.connection-status`, or `[class*="status"]` (`test/tests/e2e.spec.ts:41-47`), but the header renders none of those hooks (`frontend/src/components/Header.tsx:51-64`). The watchlist-removal test also clicks a remove button without hovering first (`test/tests/e2e.spec.ts:73-89`), while the button is only rendered on hover (`frontend/src/components/Watchlist.tsx:156-178`). As written, the E2E suite is not a reliable regression check.

## Notes

I reviewed both tracked and untracked files because the current working tree adds substantial new backend, frontend, Docker, and test code that is not part of `git diff HEAD`.

Validation used targeted repros rather than a full test pass. I confirmed the database issue with a minimal SQLite repro, and I confirmed the timestamp mismatch by evaluating `new Date(1710000000).toISOString()` which yields `1970-01-20T19:00:00.000Z`.
