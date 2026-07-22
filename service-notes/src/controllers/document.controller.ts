import type { NextFunction, Request, Response } from 'express'
import { currentUser } from '../middlewares/auth.middleware.js'
import { documentService } from '../services/document.service.js'
import { AppError } from '../shared/errors/AppError.js'
import { ok } from '../utils/response.js'

/**
 * Every handler is a thin translation: take validated input, call
 * documentService, move the result into a status code and body. No ownership
 * decision is made here.
 */

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

/**
 * The gateway caps free-tier accounts by sending `x-doc-limit` (internal and
 * trusted, like `x-user-id`). Absent or malformed reads as "no limit" — only
 * the gateway decides who is capped, this service just applies the number.
 */
function documentLimit(req: Request): number | undefined {
  const raw = req.headers['x-doc-limit']
  if (typeof raw !== 'string') return undefined
  const limit = Number(raw)
  if (!Number.isInteger(limit) || limit < 0) return undefined
  return limit
}

/** Route params are typed as string, but an empty one should read as a bad request. */
function documentId(req: Request): string {
  const id = req.params.id
  if (typeof id !== 'string' || id.length === 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Document id is required')
  }
  return id
}

export const documentController = {
  /** POST /documents — 201 with the new document. Body already validated. */
  create: handle(async (req, res) => {
    const document = await documentService.create(
      currentUser(req).id,
      req.body,
      documentLimit(req),
    )
    ok(res, 201, { document })
  }),

  /** GET /documents — 200 with the caller's documents, most recent first. */
  list: handle(async (req, res) => {
    const documents = await documentService.list(currentUser(req).id)
    ok(res, 200, { documents })
  }),

  /** GET /documents/:id — 200 or 404. */
  getById: handle(async (req, res) => {
    const document = await documentService.getById(currentUser(req).id, documentId(req))
    ok(res, 200, { document })
  }),

  /** PATCH /documents/:id — 200 with the updated document, or 404. */
  update: handle(async (req, res) => {
    const document = await documentService.update(
      currentUser(req).id,
      documentId(req),
      req.body,
    )
    ok(res, 200, { document })
  }),

  /** DELETE /documents/:id — 204, or 404 if there was nothing to delete. */
  remove: handle(async (req, res) => {
    await documentService.remove(currentUser(req).id, documentId(req))
    res.status(204).end()
  }),
}
