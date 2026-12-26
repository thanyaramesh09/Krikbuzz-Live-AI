import { useEffect, useRef, useState } from 'react';
import type { ServerWsEvent } from '../shared/types';

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface Options {
  matchId: string;
  startSeq: number | null;
  lowData: boolean;
  onEvent: (event: ServerWsEvent) => void;
}

/**
 * Reconnecting WebSocket hook with:
 * - Exponential backoff + random jitter (prevents thundering herd)
 * - Sequence tracking (`lastSeq`) & duplicate suppression
 * - Browser online/offline awareness
 */
export function useMatchSocket({ matchId, startSeq, lowData, onEvent }: Options) {
  const [status, setStatus] = useState<ConnectionState>('connecting');
  const lastSeqRef = useRef<number>(startSeq ?? 0);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  // Initialize lastSeqRef once initial snapshot loads
  useEffect(() => {
    if (startSeq !== null && startSeq > lastSeqRef.current) {
      lastSeqRef.current = startSeq;
    }
  }, [startSeq]);

  useEffect(() => {
    if (startSeq === null) return;

    let ws: WebSocket | null = null;
    let timer: number | undefined;
    let tries = 0;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      if (!navigator.onLine) {
        setStatus('offline');
        return;
      }
      setStatus(tries === 0 ? 'connecting' : 'reconnecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const compactParam = lowData ? '&compact=1' : '';
      const since = Math.max(0, lastSeqRef.current);
      const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}${compactParam}`;

      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (stopped) return;
        tries = 0;
        setStatus('live');
      };

      ws.onmessage = (evt) => {
        if (stopped) return;
        try {
          const data = JSON.parse(evt.data) as ServerWsEvent;
          if (data.type === 'ball') {
            if (data.seq <= lastSeqRef.current) return; // skip duplicate
            lastSeqRef.current = data.seq;
          }
          onEventRef.current(data);
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (stopped) return;
        if (!navigator.onLine) {
          setStatus('offline');
          return;
        }
        setStatus('reconnecting');
        scheduleReconnect();
      };

      ws.onerror = () => {
        // onclose handles retry
      };
    };

    const scheduleReconnect = () => {
      const delay = Math.min(10_000, 500 * Math.pow(2, tries++)) * (0.5 + Math.random() * 0.5);
      timer = window.setTimeout(connect, delay);
    };

    const handleOnline = () => {
      tries = 0;
      if (ws) ws.close();
      else connect();
    };
    const handleOffline = () => {
      setStatus('offline');
      if (ws) ws.close();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connect();

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (ws) ws.close();
    };
  }, [matchId, startSeq !== null, lowData]);

  return { status, lastSeqRef };
}
