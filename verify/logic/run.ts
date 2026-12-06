/**
 * 题述场景的纯逻辑验收：直接驱动 frontend/src/api/takeover-service.ts
 * （经 esbuild 打包，@/ 别名由打包脚本解析），用内存 localStorage 模拟手机持久化。
 */
import {
  acceptShiftHandover,
  auditAcceptNo,
  confirmTakeoverOrder,
  continueWithOriginalAcceptNo,
  createTakeoverOrder,
  deliverLateHandoverResult,
  disposeLegacyHandover,
  getTakeoverState,
  issueShiftReceipt,
  listShiftReceipts,
  reopenPhone,
  resetScenario,
  reverifyUnderCurrentHolder,
  switchSession,
} from '../../frontend/src/api/takeover-service'

// ---- localStorage / window shim（必须在任何业务调用前就绪） ----
const mem = new Map<string, string>()
const localStorageShim: Storage = {
  get length() {
    return mem.size
  },
  clear: () => mem.clear(),
  getItem: (key: string) => (mem.has(key) ? (mem.get(key) as string) : null),
  key: (index: number) => Array.from(mem.keys())[index] ?? null,
  removeItem: (key: string) => void mem.delete(key),
  setItem: (key: string, value: string) => void mem.set(key, String(value)),
}
;(globalThis as unknown as { window: unknown }).window = globalThis
;(globalThis as unknown as { localStorage: Storage }).localStorage = localStorageShim

let failures = 0
let checks = 0
function check(name: string, cond: boolean, detail?: unknown) {
  checks += 1
  if (cond) {
    console.log(`  ✅ ${name}`)
  } else {
    failures += 1
    console.error(`  ❌ ${name}`, detail ?? '')
  }
}
function includes(haystack: unknown, needle: string): boolean {
  return String(haystack ?? '').includes(needle)
}

function teamRowsFromStorage(): Array<Record<string, unknown>> {
  const raw = mem.get('rescue-logger:entries')
  if (!raw) return []
  return (JSON.parse(raw) as { team: Array<Record<string, unknown>> }).team ?? []
}

console.log('\n[1] 接管后基线：授权归属与固定接管时间')
{
  const s = getTakeoverState()
  check('值守手机为 N12', s.phoneId === 'N12')
  const yiNorth = s.grants.find((g) => g.region === 'NORTH' && g.holder === '乙' && g.status === '有效')
  const jiaSouth = s.grants.find((g) => g.region === 'SOUTH' && g.holder === '甲' && g.status === '有效')
  const jiaNorthOld = s.grants.find((g) => g.region === 'NORTH' && g.holder === '甲' && g.status === '已移交')
  check('乙持有北区有效授权', !!yiNorth, yiNorth)
  check('乙接管时间固定为 2026-12-06 09:05:00', yiNorth?.grantedAt === '2026-12-06 09:05:00', yiNorth?.grantedAt)
  check('甲仍持有南区有效授权', !!jiaSouth)
  check('甲的北区授权已移交', !!jiaNorthOld && jiaNorthOld.handedOverAt === '2026-12-06 09:05:00')
  const audit = auditAcceptNo('B49')
  check('B49 审计存在且尚未签出', !!audit && audit.resolution === 'pending' && audit.actualSigner === null, audit)
  check('B49 审计可查到乙接管时间', audit?.takeoverAt === '2026-12-06 09:05:00', audit?.takeoverAt)
  check('B49 审计关联北区接管单/回执', audit?.orderNo === 'JG-N12-NORTH-001' && audit?.authReceiptNo === 'JGAZ-20261206-001')
  const northReceipts = listShiftReceipts({ region: 'NORTH' })
  const southReceipts = listShiftReceipts({ region: 'SOUTH' })
  check('北区历史回执含 B41/B42 且签出人=甲', northReceipts.map((r) => r.acceptNo).sort().join(',') === 'B41,B42' && northReceipts.every((r) => r.signer === '甲' && r.signerRegion === '北区'))
  check('南区历史回执含 S21/S22 且签出人=甲（未换人）', southReceipts.map((r) => r.acceptNo).sort().join(',') === 'S21,S22' && southReceipts.every((r) => r.signer === '甲' && r.signerRegion === '南区'))
  const team = teamRowsFromStorage()
  const northTeam = team.find((r) => r['班组编号'] === 'TEAM-NORTH')
  const southTeam = team.find((r) => r['班组编号'] === 'TEAM-SOUTH')
  check('team 清单回写：北区班组负责人=乙', northTeam?.['负责人'] === '乙', northTeam?.['负责人'])
  check('team 清单回写：南区班组负责人仍=甲', southTeam?.['负责人'] === '甲', southTeam?.['负责人'])
}

console.log('\n[2] 甲的旧页面在乙接管后新签北区 B50 → 明确拒绝')
{
  const r = issueShiftReceipt('B50', { operator: '甲' })
  check('甲签 B50 返回 ok=false', r.ok === false)
  check('拒绝码为 FORBIDDEN', r.code === 'FORBIDDEN', r.code)
  check('拒绝文案含「拒绝」「北区」「乙」与接管回执号', includes(r.message, '拒绝') && includes(r.message, '北区') && includes(r.message, '乙') && includes(r.message, 'JGAZ-20261206-001'), r.message)
  const b50 = getTakeoverState().handovers.find((h) => h.acceptNo === 'B50')
  check('B50 仍未签发', b50?.status === '待签发' && !b50?.receiptNo, b50?.status)
  check('未产生 B50 回执', !listShiftReceipts({}).some((r) => r.acceptNo === 'B50'))
}

console.log('\n[3] 乙可签北区其他待办；新事项按区域归属 + 授权矩阵')
{
  const signB50 = issueShiftReceipt('B50', { operator: '乙' })
  check('乙签 B50 成功', signB50.ok && signB50.data?.signer === '乙' && signB50.data?.signerRegion === '北区', signB50.message)
  const northNew = acceptShiftHandover({ region: 'NORTH', title: '乙发起北区换岗新办' }, { operator: '乙' })
  check('乙受理北区新换岗成功，受理号 B51', northNew.ok && northNew.data?.acceptNo === 'B51' && northNew.data?.acceptor === '乙', northNew.message)
  const southNew = acceptShiftHandover({ region: 'SOUTH', title: '甲完成南区新办' }, { operator: '甲' })
  check('甲受理南区新换岗成功，受理号 S23', southNew.ok && southNew.data?.acceptNo === 'S23' && southNew.data?.acceptor === '甲', southNew.message)
  const jiaNorthNew = acceptShiftHandover({ region: 'NORTH' }, { operator: '甲' })
  check('甲跨权受理北区被拒', jiaNorthNew.ok === false && jiaNorthNew.code === 'FORBIDDEN', jiaNorthNew.message)
  const yiSignSouth = issueShiftReceipt('S23', { operator: '乙' })
  check('乙新签南区 S23 被明确拒绝（接管北区不转移南区）', yiSignSouth.ok === false && yiSignSouth.code === 'FORBIDDEN' && includes(yiSignSouth.message, '南区') && includes(yiSignSouth.message, '甲'), yiSignSouth.message)
  const jiaSignSouth = issueShiftReceipt('S23', { operator: '甲' })
  check('甲仍可签南区 S23', jiaSignSouth.ok && jiaSignSouth.data?.signer === '甲' && jiaSignSouth.data?.signerRegion === '南区', jiaSignSouth.message)
}

console.log('\n[4] B48 迟到结果 + 接管授权回执处置（转交乙路径）')
{
  const late = deliverLateHandoverResult('B48')
  check('B48 迟到结果登记成功', late.ok && !!late.data?.lateResultArrivedAt, late.message)
  const transfer = disposeLegacyHandover('B48', 'transfer', { operator: '乙' })
  check('B48 裁决转交给乙成功', transfer.ok && transfer.data?.status === '已转交' && transfer.data?.assignee === '乙', transfer.message)
  const order = getTakeoverState().orders.find((o) => o.orderNo === 'JG-N12-NORTH-001')
  check('接管单记录 B48 转交处置', !!order?.legacyDispositions.some((d) => d.acceptNo === 'B48' && d.decision === 'transfer'))
  const sign = issueShiftReceipt('B48', { operator: '乙' })
  check('乙完成 B48 余下签发', sign.ok && sign.data?.signer === '乙', sign.message)
}

console.log('\n[5] 重置后 B48「继续履行余下步骤」路径')
{
  resetScenario('after')
  const dispose = disposeLegacyHandover('B48', 'continue', { operator: '乙' })
  check('B48 裁决可继续履行余下步骤', dispose.ok && dispose.data?.dispositionLabel === '可以履行余下步骤', dispose.message)
  const sign = issueShiftReceipt('B48', { operator: '乙' })
  check('原受理号 B48 由乙完成签发', sign.ok && sign.data?.signer === '乙' && sign.data?.path === 'normal', sign.message)
}

console.log('\n[6] B49 路径一：手机重开后凭原受理号继续签发')
{
  resetScenario('after')
  const r = continueWithOriginalAcceptNo('B49', { operator: '乙' })
  check('B49 原受理号继续签发成功', r.ok && r.data?.path === 'original-continue' && r.data?.signer === '乙', r.message)
  check('B49 回执号为 HG-B49-01', r.data?.receiptNo === 'HG-B49-01', r.data?.receiptNo)
  const audit = auditAcceptNo('B49')
  check('查 B49 实际签出人=乙', audit?.actualSigner === '乙', audit)
  check('B49 受理人仍记录为甲', audit?.acceptor === '甲')
  check('B49 签出区域快照=北区', audit?.signerRegion === '北区')
  check('仍可查到乙的接管时间', audit?.takeoverAt === '2026-12-06 09:05:00')
  // 模拟手机重开：清内存缓存并从 localStorage 重载
  const reopened = reopenPhone()
  check('手机重开成功', reopened.ok && reopened.data?.phoneId === 'N12')
  const auditAfterReopen = auditAcceptNo('B49')
  check('重开后 B49 签出人仍为乙（持久化）', auditAfterReopen?.actualSigner === '乙' && auditAfterReopen?.receiptNo === 'HG-B49-01', auditAfterReopen)
  check('接管切片已持久化到 localStorage', mem.has('rescue-logger:guard-takeover:v1'))
}

console.log('\n[7] B49 路径二：从原受理恢复到乙名下重验')
{
  resetScenario('after')
  const r = reverifyUnderCurrentHolder('B49', { operator: '乙' })
  check('B49 恢复重验成功并签发', r.ok && r.data?.path === 'reverify' && r.data?.signer === '乙' && r.data?.reverifyOf === 'B49', r.message)
  check('重验回执号 HG-B49-RV1-01', r.data?.receiptNo === 'HG-B49-RV1-01', r.data?.receiptNo)
  const audit = auditAcceptNo('B49')
  check('审计 B49 实际签出人=乙（reverify）', audit?.actualSigner === '乙' && audit?.resolution === 'reverify', audit)
  const rv = getTakeoverState().handovers.find((h) => h.acceptNo === 'B49-RV1')
  check('生成乙名下重验单 B49-RV1 且关联原受理', !!rv && rv.originAcceptNo === 'B49' && rv.acceptor === '乙' && rv.status === '已签发')
}

console.log('\n[8] 已签出回执只读 / 不可重复签发')
{
  const r = issueShiftReceipt('B41', { operator: '乙' })
  check('重复签 B41 返回 CONFLICT', r.ok === false && r.code === 'CONFLICT', r.message)
  const before = listShiftReceipts({ region: 'NORTH' }).length
  issueShiftReceipt('B41', { operator: '甲' })
  const after = listShiftReceipts({ region: 'NORTH' }).length
  check('旧回执数量不变（只读快照）', before === after)
}

console.log('\n[9] 接管前时序：完整走 接管单 → 区域确认 → 授权回执 → 回写')
{
  resetScenario('before')
  const s0 = getTakeoverState()
  check('接管前：甲持有北区+南区有效授权', s0.grants.filter((g) => g.holder === '甲' && g.status === '有效').length === 2)
  check('接管前：尚无接管单/回执', s0.orders.length === 0 && s0.authReceipts.length === 0)
  const created = createTakeoverOrder({ region: 'NORTH', toHolder: '乙', note: 'N12 北区交班' }, { operator: '甲' })
  check('发起北区警戒接管单成功', created.ok && created.data?.orderNo === 'JG-N12-NORTH-001' && created.data?.status === '已受理', created.message)
  const confirmed = confirmTakeoverOrder('JG-N12-NORTH-001', '区域管控值班员')
  check('区域确认并签发接管授权回执成功', confirmed.ok && !!confirmed.data?.receiptNo && confirmed.data.toHolder === '乙', confirmed.message)
  const s1 = getTakeoverState()
  const yiNorth = s1.grants.find((g) => g.region === 'NORTH' && g.holder === '乙' && g.status === '有效')
  const jiaNorth = s1.grants.find((g) => g.region === 'NORTH' && g.holder === '甲' && g.status === '已移交')
  const jiaSouth = s1.grants.find((g) => g.region === 'SOUTH' && g.holder === '甲' && g.status === '有效')
  check('确认后乙北区授权生效且接管时间=回执签发时间', !!yiNorth && yiNorth.grantedAt === confirmed.data?.signedAt)
  check('甲北区授权转为已移交', !!jiaNorth)
  check('南区授权不随北区接管转移（甲仍有效）', !!jiaSouth)
  const stale = issueShiftReceipt('B50', { operator: '甲' })
  check('接管完成后甲旧上下文签北区 B50 被拒', stale.ok === false && stale.code === 'FORBIDDEN', stale.message)
  const yiB49 = continueWithOriginalAcceptNo('B49', { operator: '乙' })
  check('乙在新授权下续办 B49 成功', yiB49.ok && yiB49.data?.signer === '乙', yiB49.message)
  const team = teamRowsFromStorage()
  check('回写后 team 北区负责人=乙 / 南区=甲', team.find((r) => r['班组编号'] === 'TEAM-NORTH')?.['负责人'] === '乙' && team.find((r) => r['班组编号'] === 'TEAM-SOUTH')?.['负责人'] === '甲')
  const dup = confirmTakeoverOrder('JG-N12-NORTH-001')
  check('接管单不可重复确认签发回执', dup.ok === false && dup.code === 'CONFLICT', dup.message)
}

console.log('\n[10] 会话切换与浏览器钩子')
{
  resetScenario('after')
  const sw = switchSession({ operator: '甲' })
  check('切换当前身份为甲成功', sw.ok && getTakeoverState().session.operator === '甲', sw.message)
  check('全局验收钩子已挂载', typeof (globalThis as unknown as Record<string, unknown>).__GUARD_TAKEOVER__ === 'object')
}

console.log(`\n========================================`)
console.log(`检查 ${checks} 项，失败 ${failures} 项`)
if (failures > 0) {
  console.error('LOGIC VERIFICATION FAILED')
  process.exit(1)
}
console.log('LOGIC VERIFICATION PASSED')
