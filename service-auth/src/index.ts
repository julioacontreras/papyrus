/**
 * Public surface of @folio/auth.
 *
 * Deliberately absent: the PrismaClient, the repositories, and the generated
 * model types. Consumers get behaviour and DTOs. If the API needs a new fact
 * about a user, the answer is a new method on authService — never a handle to
 * the database.
 */

export { authService } from './auth.service.js'
export { AuthError, isAuthError } from './errors.js'
export type { AuthErrorCode } from './errors.js'
export { authConfig } from './config.js'
export { SUBSCRIPTION_TIERS, isSubscriptionTier } from './types.js'
export type {
  AccessTokenClaims,
  AuthResult,
  LoginInput,
  PublicUser,
  RegisterInput,
  SubscriptionTier,
  TokenPair,
} from './types.js'
