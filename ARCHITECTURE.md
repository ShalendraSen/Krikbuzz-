# Krikbuzz Live — Architecture

## High-Level Topology

```mermaid
flowchart LR
  Fan["Mobile / Desktop Browser (React + PWA)"] -->|"HTTPS /api & WSS /ws"| Server["Node.js + Express + ws"]
  Server -->|"SQL Transactions & Migrations"| PG["PostgreSQL (Supabase / pg)"]
  Server -.->|"Optional Pub/Sub & Leader Lock"| Redis["Redis (Phase 9)"]
  Server -.->|"Batched Commentary (when watching)"| Gemini["Gemini (@google/genai)"]
  Server -.->|"Chat Moderation & Tool Pick"| Groq["Groq API"]
  Server -.->|"Opt-in Wicket Alerts"| Push["Web Push (VAPID)"]
```

## Data Model (PostgreSQL)
- `users`: `id`, `email` (unique `lower(email)`), `password_hash` (bcrypt cost 10), `name`, `role` (`fan` | `admin`).
- `matches`: `id` (`"demo"`), `status`, `current_cycle`, `current_innings`, `next_open_innings`, `next_open_over`, `last_seq`.
- `balls`: `unique (match_id, seq)`, scoped by `cycle`, stores exact delivery facts, score snapshot, `template_commentary`, and optional verified `ai_commentary`.
- `predictions`: `unique (user_id, match_id, cycle, innings, over_no)`, `bucket` (`0-5` | `6-10` | `11+`), `scored_at` and `voided` flags ensure exact-once scoring across restarts.
- `chat_messages`: persisted moderated fan messages (`1–200` chars).
- `innings_summaries`: persisted 3-highlight innings summaries per `(match_id, cycle, innings)`.
- `push_subscriptions`: opt-in VAPID endpoints with `last_wicket_seq` deduplication.

## Gap-Free WebSocket Replay Design
When a client connects to `/ws?matchId=<id>&since=<seq>`:
1. **Subscribe & buffer first**: socket joins the room with `buffering = true` before any database query.
2. **Query missed balls**: server queries `balls` where `seq > since` ascending and sends them in order.
3. **Flush buffer**: any live ball published during step 2 is sorted and sent only if `seq > lastSentSeq`.
4. **Switch to live**: `buffering = false`.

On the client (`web/src/hooks/useMatchSocket.ts`):
- Tracks `lastSeq` and ignores duplicates using a bounded `Set`.
- Reconnects with exponential backoff + jitter.
- Automatically fetches `GET /api/matches/:id/balls?since=<lastSeq>` if a gap is detected.

## Atomic Match Loop & Predictions
- One single-writer queue (`MatchSimulator.step`) handles both the fixed-interval timer and admin `POST /api/matches/:id/simulate`.
- Every ball commits inside a Postgres transaction that locks the match row (`SELECT ... FOR UPDATE`), assigns `seq = last_seq + 1`, inserts the ball, and updates `next_open_innings` / `next_open_over` **before** broadcasting.
- `POST /api/matches/:id/predictions` locks that **exact same match row** inside its transaction, preventing race conditions against the first ball of an over.
- Each demo loop increments `cycle` while `seq` keeps rising forever. Balls older than 20 cycles are pruned.

## AI Guardrails (Zero Hallucinated Stats)
- **Non-blocking**: No LLM call ever sits on the ball save/broadcast path.
- **Commentary (`CommentaryWorker`)**: Every ball receives an instant template line. Only while at least 1 WebSocket client is connected, balls are batched (~10 s) into a single Gemini call. Any line containing a number or roster player not present in that ball's data is rejected.
- **Ask the Match (`askTools.ts`)**: Common questions are routed by deterministic rules first (works even with LLMs completely offline). Ambiguous questions use the LLM **only** to pick one of 11 fixed tool names and arguments; server code computes and renders every number with templates. Future predictions ("Who will win?") and prompt injections return `"I can't answer that from this match's data"`.
- **Innings Summary (`summaryWorker.ts`)**: 3 highlights are computed in code. Optional LLM phrasing is checked against highlight numbers; any mismatch falls back to the template summary.
- **Chat Moderation (`moderation.ts`)**: Local normalized filter (spacing, punctuation, leetspeak, letter swaps across English/Hindi/Hinglish) runs first so prompt-injection + abuse is always blocked even if the LLM times out (1.5 s timeout).

## Trade-offs & What Breaks First at 100,000 Fans
1. **Free-tier AI quota & single Node instance**: With 100,000 fans, chat fan-out breaks long before the ball feed — 100 chat messages/sec × 100,000 sockets = 10 million sends/sec on one event loop.
2. **Fixes at scale**:
   - Horizontal WebSocket hub fleet behind Redis pub/sub (Phase 9 already ships leader election + pub/sub + gap-fill).
   - Shard chat into rooms / regional channels, batch & sample chat frames, add slow mode.
   - Cache the most recent 200 balls in Redis/memory so a mass reconnect storm does not hit Postgres.
   - Move `balls` and `predictions` reads to read replicas.
