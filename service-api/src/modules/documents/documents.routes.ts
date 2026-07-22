import type { NextFunction, Request, Response } from 'express'
import { Router } from 'express'
import { currentUser, requireAuth } from '../../middleware/require-auth.js'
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

// Every signed-in user may read and edit their documents; the free tier is
// capped at creation time via `x-doc-limit`, enforced by service-notes (it
// owns the count). The limit is derived from the DB-loaded tier, never from
// anything the client sends.
documentsRouter.use(requireAuth)

const FREE_DOCUMENT_LIMIT = 1

documentsRouter.post(
  '/',
  handle(async (req, res) => {
    const user = currentUser(req)
    const { document } = await callNotes<{ document: unknown }>(
      'POST',
      '/documents',
      user.id,
      req.body ?? {},
      user.typeSubscription === 'PRO'
        ? undefined
        : { 'x-doc-limit': String(FREE_DOCUMENT_LIMIT) },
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
