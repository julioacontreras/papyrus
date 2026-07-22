/**
 * Base error for everything the service raises on purpose. It carries the
 * HTTP status alongside the code, so the error middleware never has to keep
 * a mapping table in sync with the service layer — the thrower decides once.
 */
export type NotesErrorCode =
  | 'UNAUTHENTICATED'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'DOCUMENT_LIMIT_REACHED'

export class AppError extends Error {
  readonly status: number
  readonly code: NotesErrorCode

  constructor(status: number, code: NotesErrorCode, message: string) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}
