import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { wsConnectionCount } from '../observability/metrics.js';
import { logger } from '../observability/logger.js';
import { RoomNames } from './rooms.js';
import type { JwtPayload } from '../middleware/auth.js';

let io: SocketIOServer;

export function createWebSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: config.CORS_ORIGIN,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth['token'] as string | undefined;
    if (!token) {
      next(new Error('Authentication required'));
      return;
    }
    try {
      const payload = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
      socket.data['auth'] = payload;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    wsConnectionCount.inc();
    logger.debug({ socketId: socket.id }, 'WebSocket client connected');

    const repoIds = socket.handshake.query['repoIds'];
    if (repoIds) {
      const ids = Array.isArray(repoIds) ? repoIds : [repoIds];
      for (const id of ids) {
        void socket.join(RoomNames.repo(id));
      }
    }

    socket.on('subscribe:repo', (repoId: string) => {
      void socket.join(RoomNames.repo(repoId));
      logger.debug({ socketId: socket.id, repoId }, 'Client subscribed to repo room');
    });

    socket.on('unsubscribe:repo', (repoId: string) => {
      void socket.leave(RoomNames.repo(repoId));
    });

    socket.on('disconnect', () => {
      wsConnectionCount.dec();
      logger.debug({ socketId: socket.id }, 'WebSocket client disconnected');
    });
  });

  return io;
}

export function getIO(): SocketIOServer {
  if (!io) throw new Error('WebSocket server not initialized');
  return io;
}
