/**
 * Runs before every test file. config/env.ts reads the environment at import
 * time, so these must be in place first — and they must not depend on a
 * developer's .env.local so the suite passes in CI too. dotenv never
 * overrides variables that are already set, so these values win.
 */
process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = 'vitest-signing-secret-at-least-32-characters-long'
process.env.DATABASE_URL = 'file:./test.db'
process.env.INTERNAL_API_KEY = 'vitest-internal-key'
