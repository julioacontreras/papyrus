import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        // Process bootstrap: binds a port and wires signals; exercised by running, not by unit tests.
        'src/server.ts',
        // Barrel re-exports only.
        'src/index.ts',
        // Instantiates the real PrismaClient at import time; repositories are tested against a mock.
        'src/config/database.ts',
        // Ambient declarations.
        'src/types/**',
        'src/**/*.test.ts',
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
})
