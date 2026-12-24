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

## 2026-12-24 — Spec Alignment & Bug Fixes (Items 1–8)
- Fix 1 (`9470b8b`): added `003_prediction_open_cycle.sql` (`next_open_cycle`), opened `2.1` during over 20 of innings 1, and opened next cycle `1.1` during over 20 of innings 2 and after early chases (tested across 3 full cycles).
- Fix 2 (`f97b03a`): leaderboard keeps predictions per cycle but sums points across the entire match.
- Fix 3 (`b01bcf8`): added `reconcilePendingPredictions` invoked on startup to score finished overs and void never-bowled overs.
- Fix 4 (`c79a301`): chat moderation matches whole words only (joining single-letter runs like `f u c k`), allows 17 normal cricket phrases (incl. `"what a grand innings"`, `"that was a bit chancy"`), and blocks `"you idiot, go die"`.
- Fix 5 (`8384995`): fixed Ask routing for player run queries, unknown players (case-insensitive, incl. Virat Kohli), boundaries, wickets fallen, and player with most sixes.
- Fix 6 (`3f7397b`): commentary guardrail rejects any person name other than the ball's batter/bowler, number words, and cricket milestones (e.g. `"fifty"`, `"century"`, `"hat-trick"`).
- Fix 7 (`9232178`): commentary and live feed display normal cricket notation (`5.3` when scoreboard is `5.3 ov`) while keeping `ball.over` starting at 1; fixed singular `"1 bye"` / `"1 leg bye"`.
- Fix 8 (`6123938`): Vite plugin injects built `/assets/*.js` and `/assets/*.css` into `web/dist/sw.js` precache list; sticky header shows cached last score and `"Offline — last updated at"` offline.
- Final verification: `npm run typecheck && npm run build && npm test` — **19/19 test files, 60/60 tests passed**.

## 2026-12-24 — Full Contract Tests & Docs Sync
- Added `tests/contract.test.ts` and updated `npm run test:contract` to test every required contract endpoint & WS check against `BASE_URL` (reading `ADMIN_EMAIL` and `ADMIN_PASSWORD` from env).
- Ran `test:contract` (11/11 passed) and `scripts/loadtest.ts` (50 clients, 15 observed balls, 8 ms max spread, 0 failures) against a local built production server (`http://127.0.0.1:3098`). Live `<LIVE_URL>` remains unverified (no deployed URL provided).
- Updated `README.md` and `ARCHITECTURE.md` so every claim strictly matches verified test/command outputs, with live LLM calls, live URL, Docker scale test, and device QA marked unverified.

## 2026-12-24 — Major Upgrade: MI vs RCB, Rich Commentary, DP Win Prob, Match Info, Cricbuzz UI
- Step 1 (`ca5a6d0`): switched teams to MI vs RCB at M. Chinnaswamy Stadium with pace/spin bowler metadata, automatic cycle rollover without resetting `seq`, shared-surname (`Sharma`) disambiguation in Ask & guardrails, and `"Simulated match"` badge.
- Step 2 (`bb3d223`): added migration `004_ball_details_and_win_prob.sql`, persisted delivery type/line/length/speed/shot/field area/fielder, built offline rich commentary generator (≥8 variations/outcome, zero back-to-back repeats, end-of-over summaries), and updated guardrails (350-char limit, true-only `FOUR`/`SIX`).
- Step 3 (`fb8b13d`): added exact DP win probability engine (`server/src/engine/winProbability.ts`) sharing `DELIVERY_PROBABILITIES` with `deliveryGenerator.ts` across both innings, wides, no-balls, ties (50/50), and terminal wins (100/0), persisted per ball for replay/reconnect parity.
- Step 4 (`d41f880`): added Cricsheet IPL venue stats processor (`scripts/fetch-cricsheet-venue.ts`, `server/src/services/venueStats.ts`, explicit `server/src/data/bowlerTypes.ts` with unknown bowlers listed and never guessed, fixed-rule pitch description) and 30-min cached Open-Meteo weather service (`server/src/services/weather.ts`).
- Step 5 (`70cfd59`): set default `SIM_INTERVAL_MS=6000`, refactored `App.tsx` into modular dark-slate Cricbuzz/ESPNcricinfo-inspired components (`ScoreHeader`, `LiveTab`, `ScorecardTab`, `MatchInfoTab`, `PredictTab`, `ChatTab`, `AskTab`, `AdminBar`, `WinProbChart`), added MI/RCB color badges, win prediction bar & chart, square chips (green 4, purple 6, red W), wicket cards, and hid `Cycle #`/`seq #` from fans.
- Verification: `npm run typecheck && npm run build && npm test` — **25/25 test files, 87/87 tests passed**.


## 2026-12-24 — Multi-Match Upgrade: Real Cricsheet Data, IPL 2027, IND vs SL T20Is, Standings, Stats & Navy/Light UI
- **Step 1 (`e72594c`)**: Downloaded Cricsheet IPL (`1,243` JSONs) and men's T20I (`3,697` JSONs) datasets, generated real `server/src/data/venueStats.json` for all 13 venues (10 IPL venues with 10 matches each; Rajkot 6, Cuttack 4, Pune 5; 69 unmapped bowlers listed and never guessed), expanded `bowlerTypes.ts`, added per-venue `WeatherService` (30-min cache), and copied `migrations/*.sql` + `data/*.json` into `server/dist/` via `scripts/copy-assets.mjs` (removed stray TS annotations in `.mjs`).
- **Step 2 (Backend & Orchestrator)**:
  - Added `server/src/data/competitions.ts` (10 IPL 2027 teams + IND & SL with ≥6 bowlers in every XI, circle-method 45-match schedule), `server/src/db/migrations/005_competitions_and_results.sql` (`competitions` + permanent `match_results`), and `server/src/services/standings.ts` (pure NRR with all-out=20.0 overs, top-4 qualification, tied playoff resolution, series scoreline, top-10 stats keyed by `teamId::playerName`).
  - Removed hardcoded `MI`/`RCB` keys from `WinProbability` (`teamA`, `teamB`, `teamAShort`, `teamBShort`, `teamAName`, `teamBName`, `deltaA`, `deltaB`).
  - Updated `guardrails.ts`, `askTools.ts`, and `commentaryWorker.ts` to validate against each match's active rosters.
  - Built `server/src/simulator/orchestrator.ts` managing 3 concurrent live slots (`demo`, `ipl-2`, `series-1`) with disjoint teams, 60 s result hold, permanent `match_results` saving, first-start instant simulation of 25 IPL matches, playoff progression (Q1, Eliminator, Q2, Final), and competition restart.
  - Wired `/api/competitions`, `/api/competitions/:id/{fixtures,standings,stats}`, per-match venue `/info` & `/weather`, and enriched `/api/matches` + `/scorecard` with `teamA`/`teamB` metadata and `shotHistory`.
  - Fixed `WeatherService.getWeather` signature so legacy numeric `nowMs` argument remains compatible (`tests/step4-match-info.test.ts`).
- **Step 3 (Tests)**: Updated `tests/step3-win-prob.test.ts` for generic `teamA`/`teamB` keys and added `tests/multi-match.test.ts` covering NRR (all-out=20.0), tied playoff resolution, series scoreline, `Tilak Varma` team+name separation, stat tie-breaks (`*` not out, best spell wickets then runs), 45-match schedule uniqueness, real Cricsheet data loading, and 3-slot live isolation.
- **Step 4 (UI Overhaul)**: Applied `#081426` navy background, `#1264F5` primary, `#19C37D` live/success, and `#F5F7FB` light surface cards across `tailwind.config.ts`, `index.css`, `index.html`, and all components. Added self-hosted Inter (`@fontsource/inter`) and SVG flags (`flag-icons`). Built `TeamBadge`, `HomeView` (Live/Upcoming/Results), `SeriesView` (Fixtures/Points Table/Series Scoreline/Stats), `StatsView` (Top 10 cards), `AnalyticsTab` (Wagon Wheel, Runs per Over by team colour, Run Worm), and floating bottom navigation bar (`Home`, `Series`, `Stats`). Fixed `AuthModal` props in `App.tsx`.
- **Verification**:
  - `npm run typecheck`: passed.
  - `npm run build`: passed (`server/dist/data/venueStats.json` and `005_competitions_and_results.sql` verified present; `vite build` bundled Inter + `flag-icons` + JS/CSS precache into `sw.js`).
  - `npm test`: **26/26 test files, 94/94 tests passed**.
  - `npm run test:contract` against built prod server (`http://127.0.0.1:3097`): **2/2 files, 11/11 tests passed**.
  - `npx tsx scripts/loadtest.ts http://127.0.0.1:3097`: **50 clients, 64 observed balls, Max spread: 16ms, Failures: 0 — LOADTEST PASSED**.
  - Note: live browser mobile/desktop screenshots were not captured because Chrome remote debugging (`DevToolsActivePort`) was unavailable in this environment.
