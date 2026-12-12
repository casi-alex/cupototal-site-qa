import { defineConfig, devices } from '@playwright/test';

// Dos modos:
//  - Producción (por defecto): BASE_URL=https://cupototal.com
//  - Carpeta local antes de desplegar: SITE_DIR=C:\ruta\al\sitio  (levanta scripts/serve.mjs)
const SITE_DIR = process.env.SITE_DIR;
const PORT = Number(process.env.PORT || 4173);
export const BASE_URL = SITE_DIR ? `http://localhost:${PORT}` : (process.env.BASE_URL || 'https://cupototal.com');
process.env.BASE_URL = BASE_URL;

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0, // 1 reintento en CI: la red de producción puede fallar puntualmente
  workers: process.env.CI ? 4 : undefined,
  reporter: [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    // Sin CHROME_PATH usa el Chromium que instala `npx playwright install chromium`.
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
    extraHTTPHeaders: { 'user-agent': 'cupototal-site-qa (+https://github.com/casi-alex/cupototal-site-qa)' },
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: SITE_DIR
    ? { command: `node scripts/serve.mjs "${SITE_DIR}" ${PORT}`, url: `${BASE_URL}/`, reuseExistingServer: !process.env.CI }
    : undefined,
});
