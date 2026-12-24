/**
 * Phase 9 multi-instance scale verification:
 *   npx tsx scripts/verify-scale.ts http://localhost:3001 http://localhost:3002
 *
 * Connects one WS client to each instance and asserts both receive the identical monotonic seq stream.
 */
import WebSocket from 'ws';

const url1 = (process.argv[2] ?? 'http://localhost:3001').replace(/\/$/, '').replace(/^http/, 'ws');
const url2 = (process.argv[3] ?? 'http://localhost:3002').replace(/\/$/, '').replace(/^http/, 'ws');
const DURATION_MS = Number(process.env.SCALE_TEST_MS ?? 12_000);

function collect(wsUrl: string): Promise<{ ws: WebSocket; seqs: number[] }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsUrl}/ws?matchId=demo`);
    const seqs: number[] = [];
    ws.once('error', reject);
    ws.once('open', () => resolve({ ws, seqs }));
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        seqs.push(msg.seq);
      }
    });
  });
}

async function main() {
  const [c1, c2] = await Promise.all([collect(url1), collect(url2)]);
  console.log(`Listening on ${url1} and ${url2} for ${DURATION_MS}ms...`);
  await new Promise((r) => setTimeout(r, DURATION_MS));
  c1.ws.close();
  c2.ws.close();

  const overlap = c1.seqs.filter((s) => c2.seqs.includes(s));
  if (overlap.length === 0) {
    console.error('FAIL: Instances did not share any ball sequence numbers');
    process.exit(1);
  }
  for (let i = 1; i < overlap.length; i += 1) {
    if (overlap[i] !== overlap[i - 1] + 1) {
      console.error(`FAIL: Gap in shared sequence: ${overlap[i - 1]} -> ${overlap[i]}`);
      process.exit(1);
    }
  }
  console.log(`SCALE VERIFICATION PASSED: ${overlap.length} matching seqs (${overlap[0]}..${overlap[overlap.length - 1]})`);
}

main().catch((err) => {
  console.error('Scale verification error:', err);
  process.exit(1);
});
