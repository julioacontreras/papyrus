import { Router } from 'express'
import { documentController } from '../controllers/document.controller.js'
import { requireAuth } from '../middlewares/auth.middleware.js'
import { validate } from '../middlewares/validation.middleware.js'
import {
  createDocumentSchema,
  updateDocumentSchema,
} from '../validators/document.validator.js'

/**
 * Document endpoints. Everything requires a signed-in user; the list and
 * detail shapes differ so a heavy body is only sent when asked for.
 *
 *   POST   /documents      201  create a document
 *   GET    /documents      200  list the caller's documents (summaries)
 *   GET    /documents/:id  200  one document with its content
 *   PATCH  /documents/:id  200  update title and/or content
 *   DELETE /documents/:id  204  delete
 */
export const documentRouter: Router = Router()

documentRouter.use(requireAuth)

documentRouter.post('/', validate(createDocumentSchema), documentController.create)
documentRouter.get('/', documentController.list)
documentRouter.get('/:id', documentController.getById)
documentRouter.patch('/:id', validate(updateDocumentSchema), documentController.update)
documentRouter.delete('/:id', documentController.remove)
