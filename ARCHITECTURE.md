# Krikbuzz Live — Architecture

## High-Level Topology

```mermaid
flowchart LR
  Fan["Mobile / Desktop Browser (React + PWA)"] -->|"HTTPS /api & WSS /ws"| Server["Node.js + Express + ws"]
  Server -->|"SQL Transactions & Migrations"| PG["PostgreSQL (pg / PGlite in local dev)"]
  Server -.->|"Optional Pub/Sub & Leader Lock"| Redis["Redis (implemented, Docker test pending)"]
  Server -.->|"Batched Commentary (when watching)"| Gemini["Gemini (@google/genai, gemini-3.5-flash-lite)"]
  Server -.->|"Chat Moderation & Tool Pick (fallback: Gemini)"| Groq["Groq API (openai/gpt-oss-20b)"]
  Server -.->|"Opt-in Wicket Alerts (off by default)"| Push["Web Push (VAPID)"]
```

## Data Model (PostgreSQL SQL Migrations)
Applied automatically on startup (`server/src/db/migrations/001_init.sql` through `005_competitions_and_results.sql`):
- `users`: `id`, `email` (unique `lower(email)`), `password_hash` (bcrypt cost 10; admin hash synced on startup when `ADMIN_PASSWORD` changes), `name`, `role` (`fan` | `admin`).
- `competitions`: `ipl-2027` and `ind-sl-2026` tournament/series state (`current_cycle`, `status`, `winner_team_id`, `winner_name`).
- `matches`: 3 concurrent live slots (`demo`, `ipl-2`, `series-1`), `competition_id`, `team_a_id`/`team_b_id`, `venue_id`, `fixture_no`, `stage`, `hold_until`, `current_cycle`, `next_open_cycle`, `next_open_innings`, `next_open_over`, `last_seq`.
- `match_results`: permanent finished-match results and scorecards (`scorecard_json`, innings totals/legal balls/all-out flags for NRR and top-10 stats).
- `balls`: `unique (match_id, seq)`, `ball_in_over` constrained `0..6` (legal balls `1..6`, opening wide/no-ball `0`), scoped by `cycle`, stores delivery details (`delivery_type`, `line`, `length`, `speed_kph`, `shot`, `field_area`, `fielder`), `win_prob_team_a`/`team_b`/`delta_a`, `template_commentary`, and optional verified `ai_commentary`.
- `predictions`: `unique (user_id, match_id, cycle, innings, over_no)`, `bucket` (`0-5` | `6-10` | `11+`), `scored_at` and `voided` flags ensure exact-once scoring. Leaderboard totals scored non-voided points across all cycles of the match.
- `chat_messages`: persisted moderated fan messages (`1–200` chars).
- `innings_summaries`: persisted 3-highlight innings summaries per `(match_id, cycle, innings)`.
- `push_subscriptions`: opt-in VAPID endpoints with `last_wicket_seq` deduplication.

## Gap-Free WebSocket Replay & Backpressure
When a client connects to `/ws?matchId=<id>&since=<seq>` (`server/src/ws/hub.ts`):
1. **Subscribe & buffer first**: socket joins the room with `buffering = true` before any database query.
2. **Chunked replay**: server queries `balls` where `seq > since` ascending and sends them in chunks (`replayChunkSize = 50`). If `bufferedAmount` rises above the high-water mark, it waits for drainage and resets the stall timer whenever `bufferedAmount` decreases, terminating only clients that make zero progress for `replayStallTimeoutMs` (10 s). Verified with 3,000 missed balls + 5 concurrent live balls (`tests/item3-replay.test.ts`).
3. **Flush buffer**: live balls buffered during replay are sorted and sent only if `seq > lastSentSeq`.
4. **Switch to live**: `buffering = false`.

Client (`web/src/hooks/useMatchSocket.ts` + `web/src/matchSync.ts`):
- Waits until the initial match snapshot loads (`enabled: snapshotLoaded`), fetches only the last 40 balls (`computeRecentSince(lastSeq, 40)`), and connects with `since=match.lastSeq`.
- Never refetches match/scorecard for old replayed balls (`seq <= snapshotSeq`), and throttles live refetches to at most once every 2 s (`createRefetchThrottle(2000)`).
- Tracks `lastSeq`, ignores duplicates, reconnects with exponential backoff + jitter, and calls `/balls?since=` on gaps.

## Atomic Match Loop & Predictions
- Single-writer queue (`MatchSimulator.step`) serves both the fixed-interval timer and admin `POST /api/matches/:id/simulate`.
- Every ball commits inside a transaction locking the match row (`SELECT ... FOR UPDATE`), assigning `seq = last_seq + 1`, inserting the ball, and updating `next_open_cycle` / `next_open_innings` / `next_open_over` **before** broadcasting.
- `POST /api/matches/:id/predictions` locks the same match row and checks `next_open_cycle`, preventing race conditions against the first ball of an over and allowing `1.1` of the next cycle to be predicted during over 20 of innings 2 or after an early chase.
- On startup, `reconcilePendingPredictions` scores any completed over whose prediction remained unscored and voids never-bowled overs from ended innings or past cycles.
- Each demo loop increments `cycle` while `seq` never resets. Balls older than 20 cycles are pruned.

## AI Guardrails & Fallbacks
- **Non-blocking**: No LLM call ever sits on the ball write/broadcast path.
- **Per-provider counters & fallback (`server/src/llm/index.ts`)**: Separate `DailyCallCounter`s for Gemini (`gemini-3.5-flash-lite`) and Groq (`openai/gpt-oss-20b`). `moderation` and `ask` try Groq first and fall back to Gemini; provider failures are logged with API keys and message text stripped.
- **Commentary (`CommentaryWorker` + `guardrails.ts`)**: Instant template line per ball; batched (~10 s) only while ≥1 WS client is connected. Rejects invented digits, number words, cricket milestones (`fifty`, `century`, `hat-trick`, etc.), other roster players, and unknown proper names (e.g. `Virat Kohli`).
- **Ask the Match (`askTools.ts`)**: Rate limited per user (10 per 60 s). Deterministic rules run first (player stats, unknown players, most sixes/fours, boundaries, wickets fallen, extras, overs, partnership, score, run rate, required rate, last wicket). Ambiguous questions use the LLM only to pick a tool; server templates write every number. Future predictions and prompt injections return `"I can't answer that from this match's data"`.
- **Chat Moderation (`moderation.ts`)**: Whole-word local filter (joining only single-letter runs like `f u c k`) runs first, followed by LLM moderation with a 1.5 s timeout enforced directly around the provider call; on error/timeout the local filter decision stands.

## Verified Local Performance & Known Limits
- **50-client local load test** (`scripts/loadtest.ts` against `node server/dist/index.js` on PGlite): 50 clients connected, 64 observed balls, **16 ms max arrival spread** (limit 1,000 ms), 5 clients disconnected for 10 s and replayed cleanly, **0 failures**.
- **Not yet verified in this environment**: Live Render/Supabase URL checks, real Gemini/Groq API calls (`scripts/check-llm.ts`), Docker 2-instance Redis test (`scripts/verify-scale.ts`), live Web Push delivery, and physical phone offline-reload testing.

## Trade-offs & What Breaks First at 100,000 Fans
1. **Free-tier AI quota & single Node instance**: At 100,000 fans, chat fan-out breaks before the ball feed — 100 chat messages/s × 100,000 sockets = 10 million sends/s on one event loop.
2. **Mitigations at scale**: horizontal WS hub fleet behind Redis pub/sub (`redisCoordinator.ts` is implemented for this), sharded chat rooms with batching/slow mode, in-memory/Redis cache of the latest 200 balls for mass reconnects, and Postgres read replicas.
