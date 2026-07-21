import type { NextFunction, Request, Response } from 'express'
import { authService } from '../services/auth.service.js'
import type { SetSubscriptionBody } from '../validators/auth.validator.js'
import { ok } from '../utils/response.js'

/**
 * Handlers for service-to-service routes. requireInternal has already run, so
 * the caller is trusted infrastructure; these are thin translations exactly
 * like authController's.
 */

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

export const internalController = {
  /**
   * PUT /internal/users/:userId/subscription — 200 with the updated user.
   * Body already validated; the tier is a cache of what billing decided.
   */
  setSubscription: handle(async (req, res) => {
    const { typeSubscription } = req.body as SetSubscriptionBody
    const userId = req.params.userId ?? ''
    const user = await authService.setSubscriptionTier(userId, typeSubscription)
    ok(res, 200, { user })
  }),
}
