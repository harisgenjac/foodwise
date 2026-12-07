/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The tests run in the app's time zone (its users are in Bosnia), whatever the machine's: set before
// the workers start, so they inherit it. The tests' clock is in src/test/clock.ts.
// (No @types/node in this package, so `process` is declared here.)
declare const process: { env: Record<string, string | undefined> }
process.env.TZ = 'Europe/Sarajevo'

// The libraries every screen needs, in one chunk that stays cached from one deploy to the next.
const VENDOR = /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser|axios|i18next|react-i18next|html-parse-stringify|void-elements|use-sync-external-store|react-hot-toast|goober)[\\/]/

// The app's code shared by several pages, grouped by folder so it is a few chunks rather than one per
// file (pages are their own chunks: routes/lazyPages.ts). Returns null for a page's own code.
function sharedChunkName(id: string): string | null {
  const path = id.replace(/\\/g, '/')
  // Icons used by several pages: one chunk (an icon used by one page stays in that page's chunk).
  if (path.includes('/node_modules/lucide-react/')) return 'icons'
  const match = path.match(/\/client\/src\/(components\/[^/]+\/|utils\/|hooks\/|context\/|api\/|i18n\/|types\/)/)
  if (!match) return null
  const folder = match[1]!
  if (folder.startsWith('components/')) return `ui-${folder.split('/')[1]}`
  return 'core'
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor', test: VENDOR, priority: 40 },
            // Everything else the entry imports (the login page, auth, i18n, the shared helpers it uses):
            // taken first, so the groups below never pull entry code into a lazy chunk or the reverse.
            { name: 'main', tags: ['$initial'], priority: 35, includeDependenciesRecursively: false },
            // A folder's shared code below 4 kB joins the one small 'shared' chunk instead of its own.
            { name: sharedChunkName, minShareCount: 2, minSize: 4096, priority: 10, includeDependenciesRecursively: false },
            { name: 'shared', minShareCount: 2, priority: 5, includeDependenciesRecursively: false },
          ],
        },
      },
    },
  },
  // Tests read the server sources (src/i18n/serverMessages.test.ts); the dev server stays limited to client/.
  ...(mode === 'test' && { server: { fs: { allow: ['..'] } } }),
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}))
