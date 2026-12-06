import { defineConfig } from '@playwright/test'
const webkit = process.env.PLAYWRIGHT_WEBKIT === '1'
export default defineConfig({
  testDir: 'tests/browser',
  workers: 1,
  timeout: 60000,
  use: {
    browserName: webkit ? 'webkit' : 'chromium',
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 960, height: 640 },
    launchOptions: webkit
      ? {}
      : {
          executablePath:
            process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
        },
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
})
