/** Transport-agnostic error so screens can branch on status without knowing
 *  whether the HTTP client or the mock backend produced it. */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }

  get isUnauthorized() {
    return this.status === 401
  }

  /** 403 from a document route means "logged in, not a subscriber". */
  get isForbidden() {
    return this.status === 403
  }

  get isNotFound() {
    return this.status === 404
  }

  /** Network failures and 5xx are the ones worth offering a retry for. */
  get isRetryable() {
    return this.status === 0 || this.status >= 500
  }
}
