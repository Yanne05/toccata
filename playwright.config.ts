import { defineConfig, devices } from '@playwright/test'

const server = (port: number, env: Record<string, string> = {}) => ({
  command: 'node dist/server/index.js',
  url: `http://127.0.0.1:${port}/healthz`,
  env: { PORT: String(port), CREATE_LIMIT_PER_10_MIN: '1000', ...env },
  reuseExistingServer: false,
})

// Exécuter « npm run build » avant les tests : ils portent sur la version de production.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 8000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:3100', locale: 'fr-FR', trace: 'retain-on-failure', ...devices['Desktop Chrome'] },
  webServer: [server(3100), server(3101, { PLAYER_GRACE_SECONDS: '2', HOST_GRACE_SECONDS: '3' })],
})
