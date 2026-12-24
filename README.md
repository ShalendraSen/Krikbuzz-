# Krikbuzz Live

Real-time T20 cricket web app built with **TypeScript (strict)**, **Node.js**, **Express**, **`ws`**, **PostgreSQL (`pg` + SQL migrations)**, **`zod`**, **React + Vite + Tailwind**, and **Vitest**. A single server serves `/api`, `/ws`, and the built SPA from one origin.

## Feature Status (Phases 1–11)
- [x] **Phase 1 — Foundation**: Monorepo structure (`/server`, `/web`, `/tests`, `/scripts`), `docker-compose.yml`, `.env.example`, `/api/health` (`{"status":"ok"}`), SPA fallback excluding `/api` & `/ws`, `test:contract`.
- [x] **Phase 2 — Database, Auth & Roles**: SQL migrations on start, exact unique constraints, seeded `demo` match, bcrypt cost 10, JWT, role always read from DB, failed login rate limit per email, unified `{ error: { code, message } }` shape.
- [x] **Phase 3 — Match Engine & Simulator**: Pure `applyDelivery` & `deriveScoreboard`, two fictional T20 teams of 11, all extra types, strike/bowler rotation (max 4 overs, no consecutive overs), single-writer fixed-interval simulator, restart recovery, monotonic `seq` across cycles, 20-cycle retention.
- [x] **Phase 4 — WebSocket Hub & Replay**: Plain `ws` at `/ws?matchId=<id>&since=<seq>`, buffering-mode gap-free replay, code `4004` unknown match, 30s heartbeat, slow-socket backpressure drop, `useMatchSocket` hook, `scripts/loadtest.ts`.
- [x] **Phase 5 — Predictions & Leaderboard**: Atomic match-row locking, `0-5`/`6-10`/`11+` buckets (10 exact / 3 adjacent / 0 otherwise), exact-once scoring across restarts, void unbowled overs, live `prediction_result` & `leaderboard` broadcasts.
- [x] **Phase 6 — Fan Chat & Moderation**: Sliding-window rate limit (5 per 10s per user, blocked messages count, `Retry-After`), normalized English/Hindi/Hinglish local filter, Groq LLM moderation (1.5s timeout, prompt-injection safe, local fallback), chat history endpoint.
- [x] **Phase 7 — AI Commentary, Ask & Summary**: `@google/genai` + Groq + Fake provider with timeouts, 429 backoff, and daily counter. Batched commentary only while viewers are connected; strict number & player guardrails; 11 canonical Ask tools with rules-first routing and template responses; innings summaries verified against code highlights.
- [x] **Phase 8 — Mobile-first Web App**: 360px-first React UI, sticky scoreboard, keyboard-operable tabs (`Live`, `Scorecard`, `Predict`, `Chat`, `Ask`), `aria-live` announcer, reduced-motion support, zero `dangerouslySetInnerHTML`, loading/empty/error/reconnecting states.
- [x] **Phase 9 — Multi-instance Redis Scale-out**: Optional `REDIS_URL` enables Redis pub/sub fan-out, leader lock with TTL/renewal, Redis rate limits, and DB gap-fill; `docker-compose.yml` `scale` profile + `scripts/verify-scale.ts`. Live single-instance hosting works identically without `REDIS_URL`.
- [x] **Phase 10 — Bonus & Extras**:
  - 10a: Installable PWA (`manifest.webmanifest`, `sw.js`) with offline last-scorecard cache (never caches auth, chat, or WS).
  - 10b: Opt-in Web Push for wickets (VAPID keys in env, off by default, background queue, dead-sub cleanup).
  - 10c: Voice Ask button using Web Speech API (shows transcript before sending, hidden where unsupported).
  - Extras: Catch me up banner, Admin Ops panel, Worm & Manhattan SVG charts, Prediction streak badge, Rate-limited emoji reactions, One-tap Demo Fan login.
- [x] **Phase 11 — Hardening & Docs**: `helmet` headers, `64kb` body limit, `zod` validation on every route, parameterized SQL only, no stack traces in responses, graceful shutdown, `ARCHITECTURE.md`.

## Render Deployment
- **Region**: Singapore
- **Build command**: `npm ci --include=dev && npm run build`
- **Start command**: `npm start`
- **Database**: Supabase Postgres **session pooler** URI as `DATABASE_URL` (direct URI requires IPv6).
- **Keep-alive**: Point UptimeRobot at `GET /api/health` every 5–10 minutes.
- **Note**: The live Render service runs a single instance (without `REDIS_URL`), which is fully supported.

## Local Setup & Commands
```bash
cp .env.example .env   # Fill in secrets
npm install
docker compose up -d postgres redis   # Optional; falls back to embedded PGlite if DATABASE_URL is unset
npm run dev            # Dev server (:3000) + Vite (:5173)
npm run typecheck      # Strict TypeScript check (server + web)
npm run build          # Build server/dist + web/dist
npm test               # Run all Vitest suites
BASE_URL=http://localhost:3000 npm run test:contract
npm run loadtest -- http://localhost:3000
```

## Multi-instance Scale Test (Docker Compose)
```bash
docker compose --profile scale up --build -d
npm run verify:scale -- http://localhost:3001 http://localhost:3002
```

## Default Local Test Accounts (override in `.env` before deploying!)
- **Admin**: `ADMIN_EMAIL` / `ADMIN_PASSWORD` (default dev: `admin@krikbuzz.local` / `AdminPass123!`)
- **Demo Fan**: `DEMO_FAN_EMAIL` / `DEMO_FAN_PASSWORD` (default dev: `fan@krikbuzz.local` / `FanPass123!`)

## Assumptions & Known Limits
- `over` numbering starts at `1`.
- Adjacent bucket prediction ("3 for the next one") grants 3 points for `0-5`↔`6-10` and `6-10`↔`11+`.
- Canonical Ask tool names are documented in `docs/SPEC.md` and `server/src/ai/askTools.ts`.
- Embedded PGlite is used automatically when `DATABASE_URL` is unset in dev/test; production always requires `DATABASE_URL` (PostgreSQL).
