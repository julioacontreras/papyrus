import type { NextFunction, Request, Response } from 'express'
import { Router } from 'express'
import { currentUser, requireAuth } from '../../middleware/require-auth.js'
import { requireSubscription } from '../../middleware/require-subscription.js'
import { HttpError } from '../../utils/http-error.js'
import { callNotes } from './notes.client.js'

/**
 * Documents endpoints as the frontend sees them, mounted under /api/documents.
 * The gateway contributes identity and the PRO gate; everything else —
 * validation, ownership, persistence — belongs to service-notes, which trusts
 * the forwarded `x-user-id` header. service-notes wraps bodies as
 * { document } / { documents }; these handlers unwrap them into the bare
 * shapes the frontend parses.
 *
 *   POST   /api/documents      201  Doc                create (body optional)
 *   GET    /api/documents      200  DocumentSummary[]  list the caller's docs
 *   GET    /api/documents/:id  200  Doc                one doc with content
 *   PATCH  /api/documents/:id  200  Doc                update title/content
 *   DELETE /api/documents/:id  204                     delete
 */
export const documentsRouter: Router = Router()

/** Keeps async rejections from becoming unhandled promises in Express 4. */
function handle(
  fn: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res).catch(next)
  }
}

/** Route params are typed as string, but an empty one should read as a bad request. */
function documentPath(req: Request): string {
  const id = req.params.id
  if (typeof id !== 'string' || id.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Document id is required')
  }
  return `/documents/${encodeURIComponent(id)}`
}

// Documents are the PRO surface: the frontend guard is UX only, this pair of
// middlewares is the actual boundary.
documentsRouter.use(requireAuth, requireSubscription)

documentsRouter.post(
  '/',
  handle(async (req, res) => {
    const { document } = await callNotes<{ document: unknown }>(
      'POST',
      '/documents',
      currentUser(req).id,
      req.body ?? {},
    )
    res.status(201).json(document)
  }),
)

documentsRouter.get(
  '/',
  handle(async (req, res) => {
    const { documents } = await callNotes<{ documents: unknown }>(
      'GET',
      '/documents',
      currentUser(req).id,
    )
    res.status(200).json(documents)
  }),
)

documentsRouter.get(
  '/:id',
  handle(async (req, res) => {
    const { document } = await callNotes<{ document: unknown }>(
      'GET',
      documentPath(req),
      currentUser(req).id,
    )
    res.status(200).json(document)
  }),
)

documentsRouter.patch(
  '/:id',
  handle(async (req, res) => {
    const { document } = await callNotes<{ document: unknown }>(
      'PATCH',
      documentPath(req),
      currentUser(req).id,
      req.body,
    )
    res.status(200).json(document)
  }),
)

documentsRouter.delete(
  '/:id',
  handle(async (req, res) => {
    await callNotes<void>('DELETE', documentPath(req), currentUser(req).id)
    res.status(204).end()
  }),
)
