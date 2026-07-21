/**
 * Auth failures are a closed set. The HTTP layer maps `code` to a status and
 * a message; it never invents its own, so the API cannot accidentally leak a
 * distinction the service deliberately hid.
 */
export type AuthErrorCode =
  | 'EMAIL_TAKEN'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_REFRESH_TOKEN'
  | 'TOKEN_REUSE_DETECTED'
  | 'USER_NOT_FOUND'

export class AuthError extends Error {
  readonly code: AuthErrorCode

  constructor(code: AuthErrorCode, message: string) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError
}
