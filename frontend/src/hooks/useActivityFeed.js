import { useEffect, useState } from 'react';

const MAX_EVENTS = 50;

const WS_EVENTS = [
  'pr:opened',
  'pr:merged',
  'pr:review_requested',
  'pr:stale',
  'deployment:failed',
];

export function useActivityFeed(socket) {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    if (!socket) return;

    const handler = (type) => (payload) => {
      const event = { type, payload, receivedAt: new Date().toISOString() };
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
