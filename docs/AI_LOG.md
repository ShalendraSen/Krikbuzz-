# AI Session Log

## 2026-12-23 — Full Phase-by-Phase Implementation
- Built Krikbuzz Live across Phases 1–11 in TypeScript strict mode (Node, Express, `ws`, Postgres `pg` + SQL migrations, `zod`, React + Vite + Tailwind, Vitest).
- Added `@electric-sql/pglite` only as an embedded real-Postgres fallback for local test execution when Docker/PostgreSQL is not installed on the host machine; production uses `pg` with `DATABASE_URL`.
- Verified `npm run typecheck`, `npm run build`, and all 7 Vitest suites (28/28 tests passing) including auth/role enforcement, pure match engine, buffering-mode WS replay, concurrent prediction atomicity, chat moderation timeout fallback (fixed by wrapping `llmProvider.moderateChat` in `withTimeout` inside `server/src/chat/moderation.ts`), and AI guardrails.
- Verified `npm run test:contract` and 50-client WebSocket load test (`scripts/loadtest.ts`) against the built production server: 15 observed balls, 10ms max spread, 0 failures.
- Scanned `server/src`, `web/src`, `tests`, and `scripts` for secrets and `dangerouslySetInnerHTML`: clean.

## 2026-12-24 — Hardening Fixes (Items 1–4 + Legal Ball Numbering)
- Noted that `docs/SPEC.md` is still the roadmap-derived spec (no official replacement file present).
- Over ball numbering (`ed551a4`): capped `ball_in_over` to legal ball counts (`0..6`), added `(wd)`/`(nb)` labels, and added forward migration `002_ball_in_over_range.sql` after `tests/auth.test.ts` caught an opening wide violating `CHECK (ball_in_over >= 1)`.
- Item 1 (`91a8863`): switched defaults to `openai/gpt-oss-20b` (Groq) and `gemini-3.5-flash-lite` (Gemini), added Groq->Gemini fallback for `moderation` and `ask`, per-provider daily call counters, sanitized failure logging (no keys/message text), per-user `/ask` rate limit (10/60s), and `scripts/check-llm.ts`. Live provider calls are unverified (no API keys configured in this environment).
- Item 2 (`5fb737e`): production startup refuses missing/default/placeholder `ADMIN_PASSWORD` or `JWT_SECRET`, and syncs the stored admin hash on startup when `ADMIN_PASSWORD` changes; demo fan login preserved.
- Item 3 (`5790e6d`): chunked backpressure-aware WebSocket replay in `server/src/ws/hub.ts` drops only stalled clients; verified 3,000 missed balls + 5 concurrent live balls arrive in exact order with 0 duplicates.
- Item 4 (`452bbf9`): `useMatchSocket` waits for snapshot load (`enabled: snapshotLoaded`), fetches only recent 40 balls, connects with `since=match.lastSeq`, ignores old replayed balls for refetch, and throttles match/scorecard refetches to at most once every 2s.
- Final verification: `npm run typecheck && npm run build && npm test` — **11/11 test files, 41/41 tests passed**.
