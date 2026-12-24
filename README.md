# Krikbuzz Live

Real-time T20 cricket web app built with **TypeScript (strict)**, **Node.js**, **Express**, **`ws`**, **PostgreSQL (`pg` + SQL migrations)**, **`zod`**, **React + Vite + Tailwind**, and **Vitest**. A single server serves `/api`, `/ws`, and the built SPA from one origin.

## Live Link
- **Live URL**: `<LIVE_URL>` *(unverified — not yet deployed from this environment; run `BASE_URL=<LIVE_URL> ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:contract` and `npm run loadtest -- <LIVE_URL>` after deploying)*

## Feature Status (Claimed Only Where Verified by Tests / Command Output)
| Area | Status | Evidence / Verification Notes |
| --- | --- | --- |
| **Foundation & SPA Fallback** | Verified locally | `tests/health.contract.test.ts` (`GET /api/health` → `{"status":"ok"}`, `/api` & `/ws` excluded from SPA fallback). |
| **Auth & Roles (M1)** | Verified locally | `tests/auth.test.ts`, `tests/contract.test.ts`, `tests/item2-secrets.test.ts` (signup always `fan`, bcrypt hash stored, 400/401/403/409/429, prod refuses default/placeholder `JWT_SECRET` & `ADMIN_PASSWORD`, admin hash synced on startup). |
| **Match Engine & Simulator (M2)** | Verified locally | `tests/engine.test.ts`, `tests/item-p7-notation.test.ts` (pure `applyDelivery`/`deriveScoreboard`, wides/no-balls/byes/leg-byes, `ball_in_over` 0..6 migration, completed-over text notation `5.3`, singular `"1 bye"`/`"1 leg bye"`, restart recovery, monotonic `seq`). |
| **WebSocket Hub & Replay (M3)** | Verified locally | `tests/ws.test.ts`, `tests/item3-replay.test.ts`, `tests/item4-request-storm.test.ts`, `scripts/loadtest.ts` (gap-free buffering replay, 3,000 missed balls + 5 live balls to slow reader in order with 0 duplicates, 50-client local load test: 64 balls, 16 ms max spread, 0 failures, snapshot-first WS connect & 2 s refetch throttle). |
| **Predictions & Leaderboard (M4)** | Verified locally | `tests/predictions.test.ts`, `tests/item-p1-predictions.test.ts`, `tests/item-p2-leaderboard.test.ts`, `tests/item-p3-reconcile.test.ts` (20 concurrent requests → 1 row, over 20 opens `2.1`, innings 2 over 20 & early chase open next cycle `1.1`, cross-cycle leaderboard totals, startup reconciliation). |
| **Fan Chat & Moderation (M5)** | Local filter verified; live Groq unverified | `tests/chat.test.ts`, `tests/item-p4-moderation.test.ts`, `tests/contract.test.ts` (5 per 10 s sliding window, 422/429 + `Retry-After`, whole-word filter passes 17 cricket phrases and blocks `"you idiot, go die"` & spaced abuse, 1.5 s timeout fallback). Real Groq API call unverified (`GROQ_API_KEY` not set). |
| **AI Commentary, Ask & Summary (M6, G2)** | Rules & guardrails verified; live LLMs unverified | `tests/ai.test.ts`, `tests/item1-llm.test.ts`, `tests/item-p5-ask.test.ts`, `tests/item-p6-guardrails.test.ts` (defaults `openai/gpt-oss-20b` & `gemini-3.5-flash-lite`, Groq→Gemini fallback, per-provider counters, sanitized logs, `/ask` 10/60 s rate limit, player/unknown-player/boundaries/wickets/most-sixes routing, rejects unknown person names/number words/milestones). Live calls via `scripts/check-llm.ts` unverified (no API keys set). |
| **Multi-Match, IPL 2027, IND vs SL & Standings** | Verified locally | `tests/multi-match.test.ts` (3 concurrent live slots `demo`/`ipl-2`/`series-1` with disjoint teams, 25 IPL matches simulated on fresh start into `match_results`, NRR with all-out=20.0 overs, tied playoff resolution, series scoreline, top-10 stats keyed by `teamId::playerName`, real Cricsheet data for all 13 venues). |
| **Mobile-first Web App (M7)** | Typecheck & build verified; device/browser screenshots pending | Navy/light-surface design system (`#081426`, `#1264F5`, `#19C37D`, `#F5F7FB`), self-hosted `@fontsource/inter`, SVG `flag-icons`, Home/Series/Stats floating bottom bar, 7-tab match page with Analytics (Wagon Wheel, Runs per Over, Run Worm). `tsc -p tsconfig.web.json --noEmit` and `vite build` pass. Live browser screenshots unverified (Chrome remote debugging unavailable in this environment). |
| **Redis Scale-out (G1)** | Implemented; Docker test unverified | `server/src/scale/redisCoordinator.ts`, `docker-compose.yml` `scale` profile, `scripts/verify-scale.ts`. Docker is not installed on this machine, so 2-instance execution is unverified. Live deployment uses single instance (no `REDIS_URL`). |
| **PWA Offline (Bonus)** | Build & precache verified; live offline reload unverified | `tests/item-p8-offline.test.ts` verifies built `web/dist/sw.js` precaches hashed `/assets/*.js` & `/assets/*.css` and never caches `/ws`, `/api/auth`, or `/chat`; sticky header shows cached last score offline. |
| **Web Push (Bonus)** | Implemented; live push unverified | Off by default (`WEB_PUSH_ENABLED=false`). Requires real VAPID keys and HTTPS origin. |
| **Voice Ask (Bonus)** | Implemented; live browser mic unverified | Uses Web Speech API and hides button when unsupported. |

## Test Logins
- **Admin**: set via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` / Render environment (production refuses to start if missing, default, or `.env.example` placeholder). Local dev default only: `admin@krikbuzz.local` / `AdminPass123!`.
- **Demo Fan**: set via `DEMO_FAN_EMAIL` and `DEMO_FAN_PASSWORD` (default: `fan@krikbuzz.local` / `FanPass123!`).

## Render Deployment
- **Region**: Singapore
- **Build command**: `npm ci --include=dev && npm run build`
- **Start command**: `npm start`
- **Database**: Supabase Postgres **session pooler** URI as `DATABASE_URL`
- **Keep-alive**: Point UptimeRobot at `GET /api/health` every 5–10 minutes.
- **Scale note**: Single Render instance (without `REDIS_URL`).

## Local Setup & Verification Commands
```bash
cp .env.example .env   # Fill in secrets (never commit .env)
npm install
npm run typecheck      # Strict TypeScript check (server + web)
npm run build          # Build server/dist + web/dist (injects JS/CSS precache into sw.js)
npm test               # Run all Vitest suites
npx tsx scripts/check-llm.ts   # Smoke-check real Gemini & Groq API keys

# Full contract tests against a running server
BASE_URL=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:contract

# 50-client WebSocket load test
npm run loadtest -- http://localhost:3000
```

## AI Usage Log (What Was Generated vs. What Changed)
- **Initial generation**: Full Phase 1–11 repository scaffold (Express API, `ws` hub, SQL migrations, pure match engine, simulator, predictions, chat moderation, LLM providers, React + Vite + Tailwind UI, PWA assets, Dockerfile, docs, and Vitest suites).
- **Bugs caught and fixed after generation**:
  1. **Chat moderation LLM timeout** (`server/src/chat/moderation.ts`): `tests/chat.test.ts` caught that a slow provider bypassed the 1.5 s timeout; wrapped `llmProvider.moderateChat` directly with `withTimeout`.
  2. **Over ball numbering & DB constraint** (`matchEngine.ts`, `App.tsx`, `002_ball_in_over_range.sql`): prevented ball `7` on overs containing wides/no-balls, labeled `(wd)`/`(nb)`, and added forward migration allowing `ball_in_over = 0` after `tests/auth.test.ts` caught a 500 on an opening wide.
  3. **LLM model defaults, fallback, counters & Ask rate limit** (`config.ts`, `.env.example`, `llm/index.ts`, `routes/matches.ts`, `scripts/check-llm.ts`): replaced deprecated `llama-3.1-8b-instant` with `openai/gpt-oss-20b` and `gemini-2.5-flash` with `gemini-3.5-flash-lite`; added Groq → Gemini fallback, separate daily counters, sanitized failure logs, and per-user `/ask` rate limit (10/60 s).
  4. **Production secret validation** (`config.ts`, `db/index.ts`): refused missing/default/placeholder `ADMIN_PASSWORD` and `JWT_SECRET` in production; synced admin password hash on startup.
  5. **Slow-reader replay drop** (`ws/hub.ts`): replaced hard 512 KB drop during replay with chunked backpressure-aware streaming that drops only stalled clients (verified with 3,000 missed balls).
  6. **Initial request storm** (`matchSync.ts`, `useMatchSocket.ts`, `App.tsx`): loaded match snapshot before opening WS (`since=match.lastSeq`), loaded only last 40 balls, ignored old replayed balls for refetch, and throttled live refetches to 2 s.
  7. **Prediction open cycle & cross-cycle leaderboard** (`003_prediction_open_cycle.sql`, `matchEngine.ts`, `predictions/service.ts`, `simulator.ts`, `index.ts`): opened `2.1` during innings 1 over 20 and next cycle `1.1` during innings 2 over 20/early chases; aggregated leaderboard points across cycles; added startup reconciliation.
  8. **Chat filter word boundaries, Ask routing & commentary guardrails** (`moderation.ts`, `askTools.ts`, `guardrails.ts`): eliminated cross-word false positives, blocked `"you idiot, go die"`, fixed player/unknown-player/boundaries/wickets/most-sixes routing, and blocked unknown proper names, number words, and cricket milestones.
  9. **Commentary notation & offline precache** (`matchEngine.ts`, `App.tsx`, `vite.config.ts`, `web/public/sw.js`): used completed-over notation (`5.3`) and singular `"1 bye"`/`"1 leg bye"`; injected built `/assets/*.js` & `/assets/*.css` into `web/dist/sw.js` and rendered cached score in sticky header offline.
  10. **Contract test expansion** (`tests/contract.test.ts`, `package.json`): expanded `test:contract` from `/api/health` only to cover every required endpoint and WebSocket contract line against `BASE_URL`.

## Verified Assumptions & Known Limits
- `over` starts at `1` in JSON; text commentary & feed display completed-over cricket notation (`5.3` matching `5.3 ov`).
- Adjacent bucket prediction ("3 for the next one") scores 3 points for `0-5`↔`6-10` and `6-10`↔`11+`.
- Official Ask tool names are not listed in Part A of `docs/SPEC.md`; all tool definitions live in `server/src/ai/askTools.ts` for easy renaming.
- Local tests ran on embedded PGlite (`USE_PGLITE=true`) because Docker/Postgres is not installed on this machine; production uses `pg` with `DATABASE_URL`.
