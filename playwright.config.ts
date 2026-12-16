import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5173'
export default defineConfig({
  testDir: './e2e',
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort --bypass-lock',
    url: baseURL,
  },
  use: {
    baseURL,
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
})
