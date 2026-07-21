import type { Response } from 'express'

/**
 * The two body shapes this service ever sends. Handlers and middlewares go
 * through these helpers, so a client can rely on `{ error: { code, message } }`
 * for every failure without exceptions.
 */

export function ok(res: Response, status: number, body: Record<string, unknown>): void {
  res.status(status).json(body)
}

export function fail(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } })
}
