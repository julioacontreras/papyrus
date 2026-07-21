import { Router } from 'express'
import { internalController } from '../controllers/internal.controller.js'
import { requireInternal } from '../middlewares/internal.middleware.js'
import { validate } from '../middlewares/validation.middleware.js'
import { setSubscriptionSchema } from '../validators/auth.validator.js'

/**
 * Service-to-service endpoints. Never reached by browsers: callers
 * authenticate with the shared `x-internal-key` header, not cookies, and the
 * gateway must not proxy /internal/* to the outside.
 *
 *   PUT /internal/users/:userId/subscription  200  set the cached tier
 */
export const internalRouter: Router = Router()

internalRouter.use(requireInternal)

internalRouter.put(
  '/users/:userId/subscription',
  validate(setSubscriptionSchema),
  internalController.setSubscription,
)
