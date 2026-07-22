/**
 * Library surface of @papyrus/auth, kept so other services (service-api) can
 * keep importing behaviour and DTOs while service-auth also runs standalone
 * via server.ts.
 *
 * Deliberately absent: the PrismaClient, the repositories, and the generated
 * model types. Consumers get behaviour and DTOs. If a consumer needs a new
 * fact about a user, the answer is a new method on authService — never a
 * handle to the database.
 */

export { authService } from './services/auth.service.js'
export { AppError, isAppError } from './shared/errors/AppError.js'
export type { AuthErrorCode } from './shared/errors/AppError.js'
// Compat aliases: earlier revisions exported AuthError/isAuthError.
export { AppError as AuthError, isAppError as isAuthError } from './shared/errors/AppError.js'
export { authConfig } from './config/env.js'
export { SUBSCRIPTION_TIERS, isSubscriptionTier } from './shared/constants.js'
export type { SubscriptionTier } from './shared/constants.js'
export type {
  AccessTokenClaims,
  AuthResult,
  LoginInput,
  PublicUser,
  RegisterInput,
  TokenPair,
} from './models/user.model.js'
