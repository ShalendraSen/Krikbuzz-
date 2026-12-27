import { useEffect, useRef, useState } from 'react';
import { resolveApiUrl, resolveWsUrl } from '../api';
import type { BallMessage, WsEvent } from '../types';

export type SocketStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface UseMatchSocketOptions {
  matchId: string;
  initialSeq: number;
  enabled?: boolean;
  onBall: (ball: BallMessage) => void;
  onEvent: (event: WsEvent) => void;
}

/**
 * WebSocket hook that:
 * - Waits until `enabled` is true (snapshot loaded) before connecting
 * - Connects to /ws?matchId=<id>&since=<lastSeq>
 * - Tracks lastSeq and ignores duplicates
 * - Fetches /api/matches/:id/balls?since= if a sequence gap appears
 * - Reconnects with exponential backoff + jitter
 */
export function useMatchSocket({
  matchId,
  initialSeq,
  enabled = true,
  onBall,
  onEvent,
}: UseMatchSocketOptions) {
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(initialSeq);
  const lastSeqRef = useRef<number>(initialSeq);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const onBallRef = useRef(onBall);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onBallRef.current = onBall;
  }, [onBall]);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
      setLastSeq(initialSeq);
    }
  }, [initialSeq]);

  useEffect(() => {
    if (!enabled) return;

    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
      setLastSeq(initialSeq);
    }

    let closedByUs = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;
    let gapFetching = false;

    const deliverBall = (ball: BallMessage) => {
      if (seenSeqsRef.current.has(ball.seq)) return;
      seenSeqsRef.current.add(ball.seq);
      if (seenSeqsRef.current.size > 600) {
        const sorted = Array.from(seenSeqsRef.current).sort((a, b) => a - b);
        for (let i = 0; i < 200; i += 1) seenSeqsRef.current.delete(sorted[i]);
      }
      if (ball.seq > lastSeqRef.current) {
        lastSeqRef.current = ball.seq;
        setLastSeq(ball.seq);
      }
      onBallRef.current(ball);
    };

    const fillGap = async (fromSeq: number) => {
      if (gapFetching) return;
      gapFetching = true;
      try {
        const res = await fetch(
          resolveApiUrl(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${fromSeq}`),
        );
        if (!res.ok) return;
        const data = (await res.json()) as { balls?: BallMessage[] };
        for (const b of data.balls ?? []) {
          deliverBall(b);
        }
      } catch {
        // will retry on reconnect
      } finally {
        gapFetching = false;
      }
    };

    const connect = () => {
      if (closedByUs) return;
      if (!navigator.onLine) {
        setStatus('offline');
        return;
      }

      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
      const url = resolveWsUrl(
        `/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`,
      );

      ws = new WebSocket(url);

      ws.onopen = () => {
        attempt = 0;
        setStatus('live');
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as WsEvent;
          if (msg.type === 'ball') {
            // Detect gap and fetch missing balls immediately
            if (lastSeqRef.current > 0 && msg.seq > lastSeqRef.current + 1) {
              void fillGap(lastSeqRef.current);
            }
            deliverBall(msg);
          } else {
            onEventRef.current(msg);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (closedByUs) return;
        if (!navigator.onLine) {
          setStatus('offline');
          return;
        }
        attempt += 1;
        setStatus('reconnecting');
        const base = Math.min(15_000, 500 * 2 ** Math.min(attempt, 5));
        const jitter = Math.random() * 400;
        reconnectTimer = window.setTimeout(connect, base + jitter);
      };

      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          // ignore
        }
      };
    };

    const onOnline = () => {
      attempt = 0;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      connect();
    };
    const onOffline = () => {
      setStatus('offline');
      ws?.close();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    connect();

    return () => {
      closedByUs = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [matchId, enabled, initialSeq]);

  return { status, lastSeq };
}
