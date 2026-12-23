import { defineConfig } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Test-account credentials live in the git-ignored .env.test-account (staging users only).
try {
  for (const line of readFileSync('.env.test-account', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)=(.*)$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]
  }
} catch {
  /* no file: role tests skip themselves */
}

export default defineConfig({
  testDir: 'e2e',
  timeout: 240_000,
  workers: 1, // roles share one staging database; keep runs sequential
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', locale: 'ar-EG', timezoneId: 'Africa/Cairo' },
  webServer: { command: 'npm run dev -- --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true },
})
