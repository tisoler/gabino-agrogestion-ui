import { defineConfig, devices } from '@playwright/test'
import { getApiBaseUrl, initRunPrefix, loadLocalEnv } from './e2e/support/env'

loadLocalEnv()
initRunPrefix()

// 127.0.0.1 (no localhost: puede resolver a un IPv6 ocupado por otra app).
// El browser pide /api mismo-origen y Vite lo proxya a la API destino
// (E2E_API_PROXY_TARGET): ningún CORS de localhost hace falta en prod.
const baseURL = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173'
const external = !!process.env.E2E_BASE_URL
const apiOrigin = getApiBaseUrl().replace(/\/api\/?$/, '')

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: external
    ? undefined
    : {
        command: 'pnpm exec vite --host 127.0.0.1 --port 5173',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          // Mismo-origen vía proxy de Vite (ver vite.config.ts); las llamadas
          // Node de los tests siguen usando getApiBaseUrl() directo.
          VITE_API_URL: '/api',
          E2E_API_PROXY_TARGET: apiOrigin,
          // Defaults dummy: sin ninguna var el SDK de Firebase revienta al
          // inicializar y la app queda en blanco. En CI/local con secrets o
          // .env.local mandan los valores reales; los mock interceptan la red.
          VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY || 'mock-api-key',
          VITE_FIREBASE_AUTH_DOMAIN: process.env.VITE_FIREBASE_AUTH_DOMAIN || 'mock.firebaseapp.com',
          VITE_FIREBASE_PROJECT_ID: process.env.VITE_FIREBASE_PROJECT_ID || 'gabino-agrogestion',
          VITE_FIREBASE_STORAGE_BUCKET: process.env.VITE_FIREBASE_STORAGE_BUCKET || 'mock.appspot.com',
          VITE_FIREBASE_MESSAGING_SENDER_ID: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
          VITE_FIREBASE_APP_ID: process.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:mockapp',
          VITE_FIREBASE_MEASUREMENT_ID: process.env.VITE_FIREBASE_MEASUREMENT_ID ?? '',
        },
      },
  // Sin proyecto admin: nunca correr con una cuenta sys-admin en CI.
  projects: [
    // La sesión se hace por test con la fixture sessionPage (support/session.ts):
    // el storageState no captura la sesión de Firebase (vive en IndexedDB).
    {
      name: 'asesor',
      testMatch: /catalogos\/.*\.spec\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'productor',
      testMatch: /acceso\.spec\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      // Sys-admin simulado: Firebase Auth y API interceptados en local.
      // No usa storageState ni cuentas reales; corre sin secrets.
      name: 'mock-admin',
      testMatch: /mock\/.*\.spec\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
})
