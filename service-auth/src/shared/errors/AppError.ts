/**
 * Base error for everything the service raises on purpose. It carries the
 * HTTP status alongside the code, so the error middleware never has to keep
 * a mapping table in sync with the service layer — the thrower decides once.
 *
 * Auth failure codes are a closed set: the middleware serializes `code` and
 * `message` verbatim and never invents its own, so the API cannot leak a
 * distinction the service deliberately hid.
 */
export type AuthErrorCode =
  | 'EMAIL_TAKEN'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_REFRESH_TOKEN'
  | 'TOKEN_REUSE_DETECTED'
  | 'USER_NOT_FOUND'
  | 'UNAUTHENTICATED'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'

export class AppError extends Error {
  readonly status: number
  readonly code: AuthErrorCode

  constructor(status: number, code: AuthErrorCode, message: string) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}
