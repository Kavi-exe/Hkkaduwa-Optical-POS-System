import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from './logger';

/** Error with an HTTP status code intended for clients. */
export class ApiError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'ApiError';
  }
}

/** Wrap async route handlers so rejections reach the error middleware. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

/** Central error handler. Never leaks internals to clients. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  if (err instanceof ZodError) {
    const message = err.issues.map((i) => i.message).join(', ');
    return res.status(400).json({ error: message || 'Invalid request data' });
  }

  if (err instanceof Error && err.name === 'MulterError') {
    const message = err.message === 'File too large' ? 'File is too large' : err.message;
    return res.status(400).json({ error: message });
  }

  // Body-parser errors (malformed JSON, oversized body, truncated multipart).
  if (err instanceof Error && (err as any).statusCode && (err as any).statusCode >= 400 && (err as any).statusCode < 500) {
    const message = (err as any).type === 'entity.parse.failed' ? 'Malformed request body' : err.message;
    return res.status((err as any).statusCode).json({ error: message });
  }

  logger.error('Unhandled error', { error: err instanceof Error ? err.message : String(err) });
  return res.status(500).json({ error: 'Internal server error' });
}

/** 404 handler for unknown API routes. */
export function notFoundHandler(_req: Request, res: Response) {
  return res.status(404).json({ error: 'Not found' });
}
