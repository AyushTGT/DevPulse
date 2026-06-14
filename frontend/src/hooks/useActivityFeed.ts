import { useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import type { ActivityEvent } from '../types/index.js';

const MAX_EVENTS = 50;

const WS_EVENTS = [
  'pr:opened',
  'pr:merged',
  'pr:review_requested',
  'pr:stale',
  'deployment:failed',
] as const;

export function useActivityFeed(socket: Socket | null): ActivityEvent[] {
  const [events, setEvents] = useState<ActivityEvent[]>([]);

  useEffect(() => {
    if (!socket) return;

    const handler = (type: ActivityEvent['type']) => (payload: ActivityEvent['payload']) => {
      const event: ActivityEvent = { type, payload, receivedAt: new Date().toISOString() };
      setEvents((prev) => [event, ...prev].slice(0, MAX_EVENTS));
    };

    const handlers = WS_EVENTS.map((type) => {
      const fn = handler(type);
      socket.on(type, fn);
      return { type, fn };
    });

    return () => {
      handlers.forEach(({ type, fn }) => socket.off(type, fn));
    };
  }, [socket]);

  return events;
}
