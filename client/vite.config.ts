/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The tests run in the app's time zone (its users are in Bosnia), whatever the machine's: set before
// the workers start, so they inherit it. The tests' clock is in src/test/clock.ts.
// (No @types/node in this package, so `process` is declared here.)
declare const process: { env: Record<string, string | undefined> }
process.env.TZ = 'Europe/Sarajevo'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Tests read the server sources (src/i18n/serverMessages.test.ts); the dev server stays limited to client/.
  ...(mode === 'test' && { server: { fs: { allow: ['..'] } } }),
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
