import { defineConfig } from '@playwright/test'

/**
 * End-to-end against the real stack: browser → Vite (proxy /api) → FastAPI → Postgres.
 * Needs the backend on BACKEND_URL (default 127.0.0.1:8020) with demo data: `uv run python scripts/demo_data.py`.
 * Tests write to that database (sales, sessions): run against a dev DB only.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1, // POS tests share the registers' session state
  retries: 0,
  reporter: [['list']],
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome', // the system Google Chrome: no browser download
    locale: 'uz-UZ',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
})
