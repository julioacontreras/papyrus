import { Router } from 'express'
import { documentRouter } from './document.routes.js'

/** Root router: everything the service serves hangs from here. */
export const router: Router = Router()

router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'service-notes' })
})

router.use('/documents', documentRouter)
