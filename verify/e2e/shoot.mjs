import { chromium } from '/workspace/verify/node_modules/playwright/index.mjs'
import { existsSync } from 'node:fs'

const CHROME = '/home/node/.cache/ms-playwright/chromium-1148/chrome-linux/chrome'
const LD_LIBRARY_PATH = [
  '/workspace/verify/chrome-root/usr/lib/aarch64-linux-gnu',
  '/workspace/verify/chrome-root/lib/aarch64-linux-gnu',
].filter((p) => existsSync(p)).join(':')

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=zh-CN'],
  env: { ...process.env, LD_LIBRARY_PATH },
})
const page = await browser.newPage({ viewport: { width: 1500, height: 1200 }, locale: 'zh-CN' })
await page.goto('http://127.0.0.1:5173/area', { waitUntil: 'networkidle' })
await page.waitForSelector('[data-testid="guard-takeover-console"]')
await page.waitForTimeout(800)
await page.screenshot({ path: '/workspace/verify/shot-area-top.png', fullPage: false })
await page.locator('[data-testid="continue-B49"]').scrollIntoViewIfNeeded()
await page.click('[data-testid="continue-B49"]')
await page.waitForTimeout(500)
await page.locator('[data-testid="audit-panel"]').scrollIntoViewIfNeeded()
await page.screenshot({ path: '/workspace/verify/shot-b49-audit.png', fullPage: false })
await page.evaluate(() => window.scrollTo(0, 0))
await page.screenshot({ path: '/workspace/verify/shot-area-full.png', fullPage: true })
console.log('screenshots saved')
await browser.close()
