import pino from 'pino';

const isDev = process.env['NODE_ENV'] !== 'production' && process.env['NODE_ENV'] !== 'test';
const level = process.env['LOG_LEVEL'] ?? (isDev ? 'debug' : 'info');

export const logger = pino({
  level,
  formatters: {
    level: (label) => ({ level: label }),
  },
  base: { service: 'devpulse-backend' },
  timestamp: pino.stdTimeFunctions.isoTime,
  ...(isDev && {
    transport: {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname,service' },
    },
  }),
});

export function childLogger(requestId: string) {
  return logger.child({ requestId });
}
