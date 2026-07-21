import { AppError } from './AppError.js'

/** 404 for unknown routes and missing resources. */
export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(404, 'NOT_FOUND', message)
    this.name = 'NotFoundError'
  }
}
