declare global {
  namespace Express {
    interface Request {
      /** Set exclusively by requireAuth. See middlewares/auth.middleware.ts. */
      user?: { id: string }
    }
  }
}

export {}
