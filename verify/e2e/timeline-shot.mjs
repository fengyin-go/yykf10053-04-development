import { chromium } from '/workspace/verify/node_modules/playwright/index.mjs'
import { existsSync } from 'node:fs'
const CHROME = '/home/node/.cache/ms-playwright/chromium-1148/chrome-linux/chrome'
const LD_LIBRARY_PATH = ['/workspace/verify/chrome-root/usr/lib/aarch64-linux-gnu', '/workspace/verify/chrome-root/lib/aarch64-linux-gnu'].filter(existsSync).join(':')
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=zh-CN'], env: { ...process.env, LD_LIBRARY_PATH } })
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, locale: 'zh-CN' })
await page.goto('http://127.0.0.1:5173/area', { waitUntil: 'networkidle' })
await page.waitForSelector('[data-testid="event-timeline"]')
await page.locator('[data-testid="event-timeline"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/verify/shot-timeline.png' })
console.log('ok')
await browser.close()
