import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { UnauthorizedError } from '../utils/errors.js';
import { asyncHandler } from './asyncHandler.js';

export interface JwtPayload {
  sub: string;
  orgId: string;
  role: 'admin' | 'viewer';
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      auth?: JwtPayload;
    }
  }
}

export const requireAuth = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];

  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError();
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
    req.auth = payload;
    next();
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }
});

export const requireAdmin = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.auth) throw new UnauthorizedError();
  if (req.auth.role !== 'admin') throw new UnauthorizedError('Admin role required');
  next();
});
