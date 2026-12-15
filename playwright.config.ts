import { defineConfig, devices } from '@playwright/test'

// Las pruebas usan un Supabase simulado (ver e2e/supabaseFalso.ts): no tocan datos reales.
export const SUPABASE_FALSO = 'https://supabase-falso.prueba.test'
const PUERTO = 4173
const ejecutable = process.env.PLAYWRIGHT_CHROMIUM_PATH

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
    launchOptions: ejecutable ? { executablePath: ejecutable } : {},
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] }, testIgnore: /computadora\.spec\.ts/ },
    { name: 'computadora', use: { ...devices['Desktop Chrome'] }, testMatch: /computadora\.spec\.ts/ },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: SUPABASE_FALSO,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'clave-de-prueba',
      VITE_MINUTOS_INACTIVIDAD: '30',
    },
  },
})
