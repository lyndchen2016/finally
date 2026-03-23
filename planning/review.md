# Review

## Findings

1. High: `README.md:16-27`, `README.md:47-67`
   The rewritten root README now points users at files and directories that do not exist in this repository: `.env.example`, `scripts/start_mac.sh`, `scripts/start_windows.ps1`, `frontend/`, `test/`, and `test/docker-compose.test.yml`. The repo root currently contains only `backend/`, `planning/`, and Claude/plugin metadata, so the documented quick start, development flow, and E2E instructions all fail immediately.

2. High: `.claude/settings.json:2-13`, `independent-reviewer/hooks/hooks.json:2-13`
   Both new `Stop` hooks run `codex exec` automatically at the end of a session and write review output back into the repo. That creates an unexpected side effect for every stop event, even when no review was requested. The two hook definitions also disagree on the output path (`planning/REVIEW.md` vs `planning/review.md`), which will split behavior on case-sensitive filesystems.

3. Medium: `.claude/agents/change-reviewer.md:6-10`, `.claude/agents/codex-reviewer.md:6-8`, `.claude/agents/reviewer.md:6`
   The reviewer agent definitions are not internally consistent and two of them contain broken paths. `codex-reviewer.md` refers to `palnning/PLAN.md`, `reviewer.md` refers to `planing/PLAN.md`, and all three agents write to `planning/REVIEW.md` instead of the lowercase path used elsewhere. As shipped, these prompts are unreliable for manual use.

4. Medium: `planning/PLAN.md:171-188`, `planning/PLAN.md:265`, `planning/PLAN.md:285`, `planning/PLAN.md:433-439`
   `PLAN.md` now treats rolling price history, session-open prices, `GET /api/prices/history/{ticker}`, and `GET /api/chat/history` as established contract. The current backend does not provide that contract: `backend/app/market/cache.py:18-63` stores only the latest `PriceUpdate`, `backend/app/market/models.py:39-48` serializes no session-open field, and `backend/app/market/stream.py:26-46` exposes only `/api/stream/prices`. Because `PLAN.md` is the shared implementation contract for agents, documenting these APIs without the corresponding code in the same change set is likely to send follow-on work in the wrong direction.

5. Medium: `planning/PLAN.md:226`, `planning/PLAN.md:531`
   The spec now says a fully sold position must remain in the database with `quantity=0` to preserve `avg_cost`, but the testing section still says a sold position "updates or disappears." Those are incompatible expectations, so downstream API, frontend, and test work no longer have a single correct behavior to target.

6. Low: `planning/PLAN.md:418-421`
   The mock LLM behavior is described as depending on "the last word of the user's message," but the actual bullets define substring matching (`contains "buy"` / `contains "watch"`). That ambiguity is small, but it will produce different mock outputs for ordinary prompts like "please buy AAPL now".

## Assumptions

I included the untracked `.claude*` and `independent-reviewer/` files because they are part of the current working-tree change set and appear intended to be used alongside the tracked edits.
