/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // `dictionary-en` only exports a Node entry point that reads its .aff/.dic
      // off disk with `fs`. The spell checker runs in the browser, so it reaches
      // the raw files directly through this alias instead.
      'dictionary-en-files': fileURLToPath(
        new URL('./node_modules/dictionary-en', import.meta.url),
      ),
    },
  },
  server: {
    port: 7001,
    // Same-origin proxy in dev: auth cookies stay first-party, so no CORS
    // and no SameSite=None. The API gateway is expected on :6000.
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:6000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx'],
    },
  },
})
