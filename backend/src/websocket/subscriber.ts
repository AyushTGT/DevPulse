import { createSubscriberRedis } from '../config/redis.js';
import { logger } from '../observability/logger.js';
import { RoomNames } from './rooms.js';
import type { WsEvent } from '../types/domain.js';

let subscriberStarted = false;

export async function startWebSocketSubscriber(io: import('socket.io').Server): Promise<void> {
  if (subscriberStarted) return;

  const subscriber = createSubscriberRedis();

  subscriber.on('error', (err: Error) => {
    logger.error({ err }, 'WebSocket Redis subscriber error');
  });

  subscriber.on('message', (_channel: string, message: string) => {
    try {
      const event = JSON.parse(message) as WsEvent;
      const room = RoomNames.repo(event.repoId);
      io.to(room).emit(event.type, event.payload);
      logger.debug({ eventType: event.type, repoId: event.repoId }, 'WS event broadcast');
    } catch (err) {
      logger.error({ err, message }, 'Failed to parse WebSocket event from Redis');
    }
  });

  await subscriber.connect();
  await subscriber.subscribe('devpulse:events');
  subscriberStarted = true;
  logger.info('WebSocket Redis subscriber started');
}
