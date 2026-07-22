import type { NextFunction, Request, Response } from 'express'
import { Router } from 'express'
import { authService } from '@folio/auth'
import { validate } from '../../middleware/validate.js'
import { ACCESS_COOKIE } from '../../utils/cookies.js'
import { callAnalytics } from './analytics.client.js'
import { trackEventSchema } from './events.schemas.js'
import type { TrackEventInput } from './events.schemas.js'

/**
 * Analytics ingestion as the frontend sees it, mounted under /api/events.
 * No requireAuth: landing_viewed fires before anyone signs in. Identity is
 * best-effort — if the access cookie resolves to a user the event carries
 * their id, otherwise it is stored anonymously. Auth trouble must never turn
 * into a failed track call.
 *
 *   POST /api/events  201  { event }  store one analytics event
 */
export const eventsRouter: Router = Router()

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

async function optionalUserId(req: Request): Promise<string | undefined> {
  const token: unknown = req.cookies?.[ACCESS_COOKIE]
  if (typeof token !== 'string' || token.length === 0) return undefined
  try {
    const user = await authService.authenticate(token)
    return user?.id
  } catch {
    return undefined
  }
}

eventsRouter.post(
  '/',
  validate(trackEventSchema),
  handle(async (req, res) => {
    const { event, props } = req.body as TrackEventInput
    const userId = await optionalUserId(req)
    const stored = await callAnalytics<{ event: unknown }>('/events', {
      event,
      ...(props !== undefined && { props }),
      ...(userId !== undefined && { userId }),
    })
    res.status(201).json(stored)
  }),
)
