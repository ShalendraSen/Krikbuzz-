# Krikbuzz Live — Specification (Derived from Roadmap PDF)

> Note: Replace or supplement this file with the original organiser requirement document if available. The items below capture every endpoint, field name, message type, constraint, and invariant specified in the Krikbuzz Live roadmap PDF.

## Assumptions to Confirm with Organisers
1. **Tool names for Ask**: The checklist mentions keeping tool names exact, though no external list was included in the PDF. We expose clean, canonical tool names: `get_score`, `get_top_scorer`, `get_top_wicket_taker`, `get_player_stats`, `get_run_rate`, `get_required_rate`, `get_last_wicket`, `get_runs_in_over`, `get_boundaries`, `get_extras`, `get_partnership`.
2. **Over numbering**: `over` starts at `1` (1 through 20 for T20).
3. **Prediction scoring**: "3 for the next one" means 3 points for an adjacent bucket (`0-5` <-> `6-10`, `6-10` <-> `11+`); `0-5` vs `11+` scores 0 points.

## Core Invariants
- Single server serves `/api`, `/ws`, and built SPA (`web/dist`) on one origin (`process.env.PORT`).
- `ws` library ONLY (no Socket.IO) on `/ws?matchId=<id>&since=<seq>`.
- Save ball to Postgres FIRST inside a single transaction locking the match row (`SELECT ... FOR UPDATE`), then broadcast.
- `seq` is monotonically increasing per match (`last + 1`), never resets on restart or demo cycle loop.
- Each demo loop increments `cycle`; scoreboard, stats, and predictions are scoped per `cycle`.
- Scoreboard derived from stored balls by one pure function; wides and no-balls do not count as legal balls.
- Only ball messages use `"type":"ball"`.
- No LLM call delays saving/broadcasting a ball. LLM never produces numbers/stats.
- Roles (`fan` | `admin`) enforced server-side from the database; never trust client-provided role.
- One error shape across all `/api` error responses: `{ "error": { "code": "...", "message": "..." } }`.
- No per-IP rate limiting that blocks 50 test clients from one machine.

## REST API Contract
- `GET /api/health` -> `200 { "status": "ok" }` (does not touch DB)
- `POST /api/auth/signup` `{ email, password, name }` -> `201 { token, user: { id, email, name, role } }` (always `fan`), `400`, `409`
- `POST /api/auth/login` `{ email, password }` -> `200 { token, user: { id, email, name, role } }`, `400`, `401` (same message for bad email/password), `429` (failed login rate limit per email)
- `GET /api/matches` -> `{ matches: [...] }` with runs, wickets, overs, run rate, batters, bowler, `openPrediction: { innings, over }`
- `GET /api/matches/:id/balls?since=<seq>` -> `{ balls: [...] }` ascending after `seq`
- `GET /api/matches/:id/scorecard` -> full cycle scorecard (innings, batting, bowling, extras, fall of wickets, overs summary)
- `POST /api/matches/:id/simulate` (admin only) `{ balls?: 1..36 }` -> `200` (401 unauth, 403 fan)
- `POST /api/matches/:id/predictions` (auth) `{ innings, over, bucket }` where bucket in `"0-5" | "6-10" | "11+"` -> `201`, `400`, `401`, `409` (locked or already predicted)
- `GET /api/matches/:id/leaderboard` -> `{ leaderboard: [{ rank, userId, name, points, correct, total }] }`
- `POST /api/matches/:id/chat` (auth) `{ text }` (1–200 chars) -> `201`, `400`, `401`, `422` (blocked), `429` (5 per 10s per user, `Retry-After`)
- `GET /api/matches/:id/chat?limit=50` -> `{ messages: [...] }`
- `POST /api/matches/:id/ask` (auth) `{ question }` -> `{ answer: "..." }`
- `GET /api/matches/:id/predictions/me` (auth, extension helper for UI) -> user's predictions for current cycle
- `GET /api/admin/ops` (admin only, extension) -> connected fans, broadcast latency, AI call counts

## WebSocket Contract (`/ws?matchId=<id>&since=<seq>`)
- Unknown match closes with code `4004`.
- Replay order: subscribe in buffering mode -> query `seq > since` -> send in order -> flush buffered live balls with `seq > lastSent` -> switch to live.
- Without `since`, send live balls only.
- Ball message:
  `{ type: "ball", seq, matchId, cycle, innings, over, ball, batter, bowler, runs, extras, wicket, score, commentary }`
- Other message types (never `"ball"`): `commentary`, `chat`, `leaderboard`, `prediction_result`, `summary`.
- Heartbeat ping/pong every 30 s. Disconnect slow sockets whose `bufferedAmount` exceeds threshold.
