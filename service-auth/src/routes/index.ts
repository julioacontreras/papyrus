import { Router } from 'express'
import { authRouter } from './auth.routes.js'
import { internalRouter } from './internal.routes.js'

/** Root router: everything the service serves hangs from here. */
export const router: Router = Router()

router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'service-auth' })
})

router.use('/auth', authRouter)
router.use('/internal', internalRouter)
