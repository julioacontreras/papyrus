import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authController } from '../controllers/auth.controller.js'
import { requireAuth } from '../middlewares/auth.middleware.js'
import { validate } from '../middlewares/validation.middleware.js'
import { loginSchema, registerSchema } from '../validators/auth.validator.js'

/**
 * Auth endpoints.
 *
 *   POST /auth/register  201  create account, sign in
 *   POST /auth/login     200  exchange credentials for cookies
 *   POST /auth/refresh   200  rotate the refresh token, reissue both
 *   POST /auth/logout    204  revoke this device's token family
 *   GET  /auth/me        200  the signed-in user
 */
export const authRouter: Router = Router()

/**
 * Credential endpoints are the ones worth guessing against, so they get a
 * tighter limit than the rest of the service. Keyed by IP; a real deployment
 * behind a proxy needs `app.set('trust proxy', ...)` for this to be accurate.
 */
const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' } },
})

/** Refresh is called routinely by every open tab, so its ceiling is higher. */
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' } },
})

authRouter.post(
  '/register',
  credentialsLimiter,
  validate(registerSchema),
  authController.register,
)

authRouter.post(
  '/login',
  credentialsLimiter,
  // One generic message: field-level detail on a login form tells an attacker
  // which half of the pair to keep working on.
  validate(loginSchema, {
    errorStatus: 401,
    errorCode: 'INVALID_CREDENTIALS',
    errorMessage: 'Invalid email or password',
  }),
  authController.login,
)

authRouter.post('/refresh', refreshLimiter, authController.refresh)
authRouter.post('/logout', authController.logout)
authRouter.get('/me', requireAuth, authController.me)
