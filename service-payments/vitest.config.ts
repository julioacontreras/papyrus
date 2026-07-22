import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // env.ts reads process.env at import time; these take precedence over
    // .env.local because dotenv never overrides existing variables.
    env: {
      NODE_ENV: 'test',
      STRIPE_SECRET_KEY: 'sk_test_dummy',
      STRIPE_PRICE_ID: 'price_test_dummy',
      STRIPE_WEBHOOK_SECRET: 'whsec_test_dummy',
      INTERNAL_API_KEY: 'test-internal-key',
      FRONTEND_URL: 'http://frontend.test',
      AUTH_SERVICE_URL: 'http://auth.test',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // server.ts binds a port and is exercised in integration, not unit tests.
      exclude: ['src/server.ts'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
})
