# Krikbuzz Live: rules for every task

Read `docs/SPEC.md` before any work. Endpoint paths, field names, message types and tool names in it must match exactly.

Stack: TypeScript strict, Node LTS, Express, `ws` (NOT Socket.IO), Postgres with `pg` and SQL migrations, `zod`, React + Vite + Tailwind, Vitest.
One server serves `/api`, `/ws` and the built web app on one origin.

## Invariants
1. Save a ball to the database first, then broadcast it.
2. `seq` is per match, goes up by exactly 1, and never resets (not on restart, not when the demo match loops).
3. Each loop of the demo is a new cycle. Scoreboard, stats and predictions are per cycle.
4. The scoreboard is derived from stored balls by one pure function. Wides and no-balls do not count as legal balls.
5. Only ball messages have `"type":"ball"`.
6. No LLM call may delay saving or broadcasting a ball.
7. The LLM never produces a statistic. Numbers come from our data.
8. Roles are enforced on the server. Never accept a role from a client.
9. Secrets live only in `.env` (git-ignored). Keep `.env.example` current.
10. Every LLM call has a timeout and a non-LLM fallback.
11. No per-IP limits that would block 50 test clients from one machine.

## How to work
- Show a plan first and wait for my approval.
- Write tests with each feature, run them, and show real output before saying it is done.
- Never delete or weaken a test to make it pass.
- Check current official docs for SDKs and model names; do not rely on memory.
- Make small commits. Append each session to `docs/AI_LOG.md`.
