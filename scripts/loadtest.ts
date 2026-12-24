/**
 * Phase 4 Load Test:
 *   npx tsx scripts/loadtest.ts <url>
 *
 * Connects 50 WebSocket clients to /ws?matchId=demo, verifies:
 *  - Zero sequence gaps
 *  - Zero duplicate seq numbers
 *  - Arrival spread across clients <= 1000 ms for every live ball
 *  - Disconnects 5 clients for 10s, reconnects with since=<lastSeq>, verifies full sequence completeness
 */
import WebSocket from 'ws';

const baseUrl = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const wsBase = baseUrl.replace(/^http/, 'ws');
const CLIENT_COUNT = Number(process.env.LOADTEST_CLIENTS ?? 50);
const DISCONNECT_COUNT = 5;
const DISCONNECT_MS = Number(process.env.LOADTEST_DISCONNECT_MS ?? 10_000);
const OBSERVE_MS = Number(process.env.LOADTEST_OBSERVE_MS ?? 12_000);

interface ClientState {
  id: number;
  ws: WebSocket;
  seqs: number[];
  seen: Set<number>;
  disconnected: boolean;
}

const arrivalTimes = new Map<number, number[]>();
const failures: string[] = [];

function connectClient(id: number, since?: number): Promise<ClientState> {
  return new Promise((resolve, reject) => {
    const query = since !== undefined ? `matchId=demo&since=${since}` : 'matchId=demo';
    const ws = new WebSocket(`${wsBase}/ws?${query}`);
    const state: ClientState = { id, ws, seqs: [], seen: new Set(), disconnected: false };

    const onError = (err: Error) => reject(err);
    ws.once('error', onError);
    ws.once('open', () => {
      ws.off('error', onError);
      resolve(state);
    });

    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString()) as { type: string; seq?: number };
      if (msg.type !== 'ball' || typeof msg.seq !== 'number') return;

      if (state.seen.has(msg.seq)) {
        failures.push(`Client ${id} received duplicate seq ${msg.seq}`);
        return;
      }
      state.seen.add(msg.seq);
      state.seqs.push(msg.seq);

      if (since === undefined && !state.disconnected) {
        const list = arrivalTimes.get(msg.seq) ?? [];
        list.push(Date.now());
        arrivalTimes.set(msg.seq, list);
      }
    });
  });
}

async function run() {
  console.log(`Connecting ${CLIENT_COUNT} WebSocket clients to ${wsBase}/ws?matchId=demo ...`);
  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) => connectClient(i + 1)),
  );
  console.log(`Connected ${clients.length} clients. Observing live balls for ${OBSERVE_MS}ms...`);

  await new Promise((r) => setTimeout(r, OBSERVE_MS));

  // Disconnect 5 clients for 10s, record their lastSeq
  const victims = clients.slice(0, DISCONNECT_COUNT);
  const victimLastSeq = new Map<number, number>();
  for (const v of victims) {
    const last = v.seqs[v.seqs.length - 1] ?? 0;
    victimLastSeq.set(v.id, last);
    v.disconnected = true;
    v.ws.close();
  }
  console.log(`Disconnected ${victims.length} clients for ${DISCONNECT_MS}ms...`);

  await new Promise((r) => setTimeout(r, DISCONNECT_MS));

  // Reconnect the 5 clients with since=<lastSeq>
  const reconnected = await Promise.all(
    victims.map((v) => connectClient(v.id, victimLastSeq.get(v.id) ?? 0)),
  );

  // Give replay a moment to flush and receive one more ball
  await new Promise((r) => setTimeout(r, 3500));

  // Verify live clients (never disconnected)
  const steadyClients = clients.slice(DISCONNECT_COUNT);
  let maxSpreadMs = 0;

  for (const [seq, times] of arrivalTimes.entries()) {
    if (times.length < 2) continue;
    const spread = Math.max(...times) - Math.min(...times);
    if (spread > maxSpreadMs) maxSpreadMs = spread;
    if (spread > 1000) {
      failures.push(`Ball seq ${seq} arrival spread ${spread}ms exceeded 1000ms`);
    }
  }

  for (const c of steadyClients) {
    if (c.seqs.length === 0) {
      failures.push(`Steady client ${c.id} received 0 balls`);
      continue;
    }
    for (let i = 1; i < c.seqs.length; i += 1) {
      if (c.seqs[i] !== c.seqs[i - 1] + 1) {
        failures.push(`Steady client ${c.id} gap: ${c.seqs[i - 1]} -> ${c.seqs[i]}`);
      }
    }
  }

  // Verify reconnected clients received every ball from lastSeq+1 onward without gaps/duplicates
  for (let i = 0; i < reconnected.length; i += 1) {
    const rc = reconnected[i];
    const startSeq = victimLastSeq.get(rc.id) ?? 0;
    const combined = Array.from(new Set([...victims[i].seqs, ...rc.seqs])).sort((a, b) => a - b);
    if (rc.seqs.length === 0) {
      failures.push(`Reconnected client ${rc.id} received 0 replayed/live balls after seq ${startSeq}`);
    }
    for (let j = 1; j < combined.length; j += 1) {
      if (combined[j] !== combined[j - 1] + 1) {
        failures.push(`Reconnected client ${rc.id} sequence gap: ${combined[j - 1]} -> ${combined[j]}`);
      }
    }
  }

  // Clean up sockets
  for (const c of [...steadyClients, ...reconnected]) {
    try {
      c.ws.close();
    } catch {
      // ignore
    }
  }

  console.log(
    `Observed balls: ${arrivalTimes.size}, Max spread: ${maxSpreadMs}ms, Failures: ${failures.length}`,
  );
  if (failures.length > 0) {
    for (const f of failures.slice(0, 20)) console.error(`FAIL: ${f}`);
    process.exit(1);
  }
  console.log('LOADTEST PASSED');
}

run().catch((err) => {
  console.error('Loadtest error:', err);
  process.exit(1);
});
