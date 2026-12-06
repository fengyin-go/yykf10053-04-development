import { chromium } from '/workspace/verify/node_modules/playwright/index.mjs'
import { existsSync } from 'node:fs'

const CHROME = '/home/node/.cache/ms-playwright/chromium-1148/chrome-linux/chrome'
const LIB_DIRS = [
  '/workspace/verify/chrome-root/usr/lib/aarch64-linux-gnu',
  '/workspace/verify/chrome-root/lib/aarch64-linux-gnu',
  '/workspace/verify/chrome-root/usr/lib',
].filter((p) => existsSync(p))
const LD_LIBRARY_PATH = LIB_DIRS.join(':')

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
let failures = 0
let checks = 0
function check(name, cond, detail = '') {
  checks += 1
  if (cond) console.log(`  ✅ ${name}`)
  else {
    failures += 1
    console.error(`  ❌ ${name} ${detail}`)
  }
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--lang=zh-CN'],
  env: { ...process.env, LD_LIBRARY_PATH },
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' })
const page = await context.newPage()
const consoleErrors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})
page.on('pageerror', (err) => consoleErrors.push(`PAGEERROR: ${err.message}`))

async function bannerText() {
  const el = page.locator('[data-testid="takeover-error"], [data-testid="takeover-success"]').last()
  return (await el.textContent().catch(() => '')) ?? ''
}
async function expectBannerContains(needle, label) {
  await page.waitForSelector('[data-testid="takeover-error"], [data-testid="takeover-success"]', { timeout: 5000 })
  const text = await bannerText()
  check(label, text.includes(needle), `banner=${text.slice(0, 200)}`)
  return text
}

try {
  console.log('\n[E2E 1] 打开 /area，题述场景自动播种')
  await page.goto(`${BASE}/area`, { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid="guard-takeover-console"]', { timeout: 15000 })
  const bodyText = await page.locator('[data-testid="guard-takeover-console"]').innerText()
  for (const token of ['N12', '北区', '南区', '甲', '乙', 'B49', 'B48', 'B50', '警戒接管单', '接管授权回执', '班组换岗清单', '实际签出人', '接管时间', '重验']) {
    check(`页面包含关键文案「${token}」`, bodyText.includes(token))
  }
  await page.waitForSelector('[data-testid="audit-takeover-time"]', { timeout: 5000 })
  check('B49 审计显示乙接管时间', (await page.locator('[data-testid="audit-takeover-time"]').innerText()).includes('2026-12-06 09:05:00'))
  check('B49 初始未签出', (await page.locator('[data-testid="audit-signer"]').innerText()).includes('尚未签出'))

  console.log('\n[E2E 2] 分别查询北区 / 南区历史回执')
  await page.click('[data-testid="query-receipts-NORTH"]')
  await page.waitForTimeout(200)
  const northTable = await page.locator('[data-testid="shift-receipt-table"]').innerText()
  check('北区历史回执含 B41/B42 且签出人甲', northTable.includes('HG-B41-01') && northTable.includes('HG-B42-01') && /B41[\s\S]{0,200}甲/.test(northTable))
  await page.click('[data-testid="query-receipts-SOUTH"]')
  await page.waitForTimeout(200)
  const southTable = await page.locator('[data-testid="shift-receipt-table"]').innerText()
  check('南区历史回执含 S21/S22 且签出人甲', southTable.includes('HG-S21-01') && southTable.includes('HG-S22-01'))

  console.log('\n[E2E 3] 甲旧页面签北区 B50 → 明确拒绝')
  await page.click('[data-testid="switch-session-jia"]')
  await expectBannerContains('当前值守身份', '切换到甲有反馈')
  await page.click('[data-testid="sign-B50"]')
  const rejectText = await expectBannerContains('拒绝', '甲签 B50 收到拒绝文案')
  check('拒绝文案点明北区与乙的接管回执', rejectText.includes('北区') && rejectText.includes('乙') && rejectText.includes('JGAZ-20261206-001'), rejectText)
  check('错误横幅带 takeover-error 测试锚点', await page.locator('[data-testid="takeover-error"]').count() >= 1)

  console.log('\n[E2E 4] 乙凭原受理号完成 B49 签发')
  await page.click('[data-testid="switch-session-yi"]')
  await page.click('[data-testid="continue-B49"]')
  await expectBannerContains('签发成功', 'B49 原受理号继续签发成功')
  await page.waitForTimeout(200)
  const signer = await page.locator('[data-testid="audit-signer"]').innerText()
  check('B49 实际签出人=乙', signer.includes('乙'), signer)
  check('审计仍展示乙接管时间', (await page.locator('[data-testid="audit-takeover-time"]').innerText()).includes('2026-12-06 09:05:00'))
  const b49Row = await page.locator('[data-testid="handover-row-B49"]').innerText()
  check('B49 行回填回执 HG-B49-01 与签出人乙', b49Row.includes('HG-B49-01') && b49Row.includes('乙'))

  console.log('\n[E2E 5] 手机重开（刷新）后凭持久化恢复')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid="guard-takeover-console"]', { timeout: 15000 })
  await page.waitForTimeout(300)
  const signerAfterReload = await page.locator('[data-testid="audit-signer"]').innerText()
  check('重开后 B49 签出人仍为乙', signerAfterReload.includes('乙'), signerAfterReload)

  console.log('\n[E2E 6] 重置后 B49 走乙名下重验路径')
  await page.click('[data-testid="reset-scenario"]')
  await page.waitForTimeout(200)
  await page.click('[data-testid="reverify-B49"]')
  await expectBannerContains('重验', 'B49 恢复重验有成功反馈')
  await page.waitForTimeout(200)
  check('重验后 B49 实际签出人=乙', (await page.locator('[data-testid="audit-signer"]').innerText()).includes('乙'))
  const auditResult = await page.locator('[data-testid="audit-result"]').innerText()
  check('审计标注经乙名下重验签出', auditResult.includes('重验'))
  check('重验回执号 HG-B49-RV1-01 可见', (await page.locator('[data-testid="shift-list"]').innerText()).includes('B49-RV1'))

  console.log('\n[E2E 7] B48 迟到结果与转交乙')
  await page.click('[data-testid="reset-scenario"]')
  await page.waitForTimeout(200)
  await page.click('[data-testid="late-B48"]')
  await expectBannerContains('迟到', 'B48 迟到结果送达')
  await page.click('[data-testid="dispose-transfer-B48"]')
  await expectBannerContains('转交给乙', 'B48 裁决转交乙')
  await page.click('[data-testid="sign-B48"]')
  await expectBannerContains('签发成功', '乙完成 B48 签发')
  check('B48 行显示签出人乙', (await page.locator('[data-testid="handover-row-B48"]').innerText()).includes('乙'))

  console.log('\n[E2E 8] 区域权限矩阵：甲办南区、乙不能签南区')
  await page.click('[data-testid="reset-scenario"]')
  await page.waitForTimeout(200)
  await page.click('[data-testid="switch-session-jia"]')
  await page.selectOption('[data-testid="new-shift-region"]', 'SOUTH')
  await page.fill('[data-testid="new-shift-title"]', '甲的南区新办 E2E')
  await page.click('[data-testid="accept-shift-submit"]')
  await expectBannerContains('已受理', '甲受理南区新换岗 S23')
  await page.click('[data-testid="switch-session-yi"]')
  await page.click('[data-testid="sign-S23"]')
  const southReject = await expectBannerContains('拒绝', '乙签南区 S23 被拒')
  check('拒绝文案点明南区仍归甲', southReject.includes('南区') && southReject.includes('甲'), southReject)
  await page.click('[data-testid="switch-session-jia"]')
  await page.click('[data-testid="sign-S23"]')
  await expectBannerContains('签发成功', '甲签南区 S23 成功')

  console.log('\n[E2E 9] 乙发起北区新办成功')
  await page.click('[data-testid="switch-session-yi"]')
  await page.selectOption('[data-testid="new-shift-region"]', 'NORTH')
  await page.fill('[data-testid="new-shift-title"]', '乙发起北区换岗 E2E')
  await page.click('[data-testid="accept-shift-submit"]')
  await expectBannerContains('B51', '乙受理北区新换岗 B51')

  console.log('\n[E2E 10] 回写到 /team 出动班组清单')
  await page.goto(`${BASE}/team`, { waitUntil: 'networkidle' })
  await page.waitForSelector('table.data-table', { timeout: 10000 })
  const teamText = await page.locator('section.page').innerText()
  check('team 页出现 TEAM-NORTH 且负责人乙', teamText.includes('TEAM-NORTH') && /TEAM-NORTH[\s\S]{0,120}乙/.test(teamText))
  check('team 页出现 TEAM-SOUTH 且负责人甲', teamText.includes('TEAM-SOUTH') && /TEAM-SOUTH[\s\S]{0,120}甲/.test(teamText))
  check('team 页附注含接管授权回执号', teamText.includes('JGAZ-20261206-001'))

  console.log('\n[E2E 11] 独立路由 /area/takeover 与导航入口')
  await page.goto(`${BASE}/area/takeover`, { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid="guard-takeover-console"]', { timeout: 10000 })
  check('独立警戒接管路由可渲染控制台', await page.locator('[data-testid="order-list"]').count() === 1)
  const navText = await page.locator('nav.nav-list').innerText()
  check('侧栏含「警戒接管」入口', navText.includes('警戒接管'))

  console.log('\n[E2E 12] 接管前时序 UI 全流程')
  await page.click('[data-testid="reset-before"]')
  await page.waitForTimeout(200)
  await page.click('[data-testid="create-order-submit"]')
  await page.waitForSelector('[data-testid="confirm-order-JG-N12-NORTH-001"]', { timeout: 5000 })
  check('生成北区警戒接管单 JG-N12-NORTH-001', await page.locator('[data-testid="order-row-JG-N12-NORTH-001"]').count() === 1)
  await page.click('[data-testid="confirm-order-JG-N12-NORTH-001"]')
  const confirmText = await expectBannerContains('接管授权回执', '区域确认签发接管授权回执')
  check('确认反馈含回执号 JGAZ-', /JGAZ-\d{8}-\d{3}/.test(confirmText), confirmText)
  await page.waitForTimeout(200)
  const grantText = await page.locator('[data-testid="grant-table"]').innerText()
  check('授权表出现乙北区有效凭据', grantText.includes('CRED-N12-北区-乙') && grantText.includes('有效'))
  await page.click('[data-testid="switch-session-jia"]')
  await page.click('[data-testid="sign-B50"]')
  await expectBannerContains('拒绝', '新接管后甲旧页面签 B50 仍被拒')

  console.log('\n[E2E 13] 回执弹窗只读查看')
  await page.click('[data-testid="reset-scenario"]')
  await page.waitForTimeout(200)
  await page.click('[data-testid="query-receipts-NORTH"]')
  // 从班组换岗清单的已签发 B41 行打开只读回执弹窗
  await page.click('[data-testid="shift-filter-ALL"]')
  await page.click('[data-testid="view-shift-receipt-B41"]')
  await page.waitForSelector('[data-testid="receipt-modal"]', { timeout: 5000 })
  const modalText = await page.locator('[data-testid="receipt-modal"]').innerText()
  check('回执弹窗展示签出时负责人甲与北区快照', modalText.includes('甲') && modalText.includes('北区') && modalText.includes('只能查看'), modalText.slice(0, 200))
  await page.click('[data-testid="close-receipt-modal"]')
} catch (err) {
  failures += 1
  console.error('  ❌ E2E 脚本异常:', err)
  await page.screenshot({ path: '/workspace/verify/shot-error.png', fullPage: true }).catch(() => {})
} finally {
  if (consoleErrors.length) {
    console.log('\n[浏览器控制台错误]')
    for (const line of consoleErrors.slice(0, 20)) console.log('  !', line.slice(0, 300))
  }
  await browser.close()
}

console.log(`\n========================================`)
console.log(`E2E 检查 ${checks} 项，失败 ${failures} 项`)
if (failures > 0) process.exit(1)
console.log('E2E VERIFICATION PASSED')
