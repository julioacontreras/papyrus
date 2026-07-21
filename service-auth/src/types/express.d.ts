import type { PublicUser } from '../models/user.model.js'

declare global {
  namespace Express {
    interface Request {
      /** Set exclusively by requireAuth. See middlewares/auth.middleware.ts. */
      user?: PublicUser
    }
  }
}

export {}
