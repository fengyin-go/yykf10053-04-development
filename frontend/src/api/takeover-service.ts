import { listRows, saveRows } from '@/data/local-store'
import {
  clearTakeoverStorage,
  loadTakeoverState,
  reloadTakeoverState,
  resetTakeoverState,
  saveTakeoverState,
} from '@/data/takeover-store'
import {
  acceptHandover as domainAcceptHandover,
  authorizeRegionWrite,
  auditAcceptNo as domainAuditAcceptNo,
  confirmTakeoverOrder as domainConfirmOrder,
  continueOriginalIssue as domainContinueOriginal,
  createTakeoverOrder as domainCreateOrder,
  deliverLateResult as domainDeliverLate,
  disposeLegacyHandover as domainDisposeLegacy,
  issueShiftReceipt as domainIssueReceipt,
  listHandovers,
  listShiftReceipts as domainListShiftReceipts,
  queryRegionHistory as domainQueryRegionHistory,
  resolveActor,
  reverifyFromOriginal as domainReverify,
  switchSession as domainSwitchSession,
  DUTY_PHONE_ID,
  REGION_LIST,
  type AcceptAudit,
  type ActorContext,
  type CreateOrderInput,
  type GuardResult,
  type GuardTakeoverState,
  type LegacyDecision,
  type RegionCode,
  type ScenarioPhase,
  type ShiftHandover,
  type ShiftReceipt,
  type TakeoverOrder,
  type AuthReceipt,
} from '@/domain/guard-takeover'
import type { EntryRow } from '@/data/types'

/**
 * 警戒接管对外统一服务：组件与外部验收脚本（window.__GUARD_TAKEOVER__）
 * 都只通过这里操作；所有写操作先过区域授权闸门，再落盘并回写 team 清单。
 */

export function getTakeoverState(): GuardTakeoverState {
  const state = loadTakeoverState()
  syncTeamShiftList(state)
  return state
}

/**
 * 把区域授权的当前结果回写到「出动班组」(team) 数据，
 * 即题述「区域确认的授权结果回写到班组换岗清单」的跨模块落点。
 * 幂等：按班组编号 TEAM-NORTH / TEAM-SOUTH upsert。
 */
export function syncTeamShiftList(state: GuardTakeoverState = loadTakeoverState()): EntryRow[] {
  const rows = listRows('team')
  let changed = false

  for (const region of REGION_LIST) {
    const grant = state.grants
      .filter((item) => item.region === region.code && item.status === '有效')
      .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0]
    const index = rows.findIndex((row) => String(row['班组编号']) === region.teamId)
    const holder = grant?.holder ?? '待接管'
    const isUnchangedSouth = region.code === 'SOUTH' && holder === '甲'
    const summary =
      `区域管控授权回写班组换岗清单：${region.name}（${region.teamName}）当前负责人=${holder}` +
      (isUnchangedSouth ? '（南区未换人，仍由甲负责）' : '') +
      `；值守手机 ${state.phoneId}` +
      `；接管单 ${grant?.orderNo ?? '—'}；接管授权回执 ${grant?.receiptNo ?? '—'}；授权凭据 ${grant?.credential ?? '—'}。`

    const patch: Record<string, string | number | boolean> = {
      班组编号: region.teamId,
      值班日期: '2026-12-06',
      出勤人员: `${region.teamName}值守人员`,
      车辆编号: '未登记',
      负责人: holder,
      附注: summary,
      警戒区域: region.name,
      区域班组: region.teamName,
      值守手机: state.phoneId,
      区域授权状态: grant?.status ?? '无有效授权',
      接管时间: grant?.grantedAt ?? '',
      接管单号: grant?.orderNo ?? '',
      接管授权回执号: grant?.receiptNo ?? '',
      回写时间: new Date().toISOString(),
    }

    if (index >= 0) {
      const current = rows[index]
      const merged: EntryRow = { ...current, ...patch, status: '已确认', pending: false, abnormal: false }
      if (JSON.stringify(current) !== JSON.stringify(merged)) {
        rows[index] = merged
        changed = true
      }
    } else {
      const id = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
      rows.push({ id, ...patch, status: '已确认', pending: false, abnormal: false })
      changed = true
    }
  }

  if (changed) saveRows('team', rows)
  return rows
}

function commit(state: GuardTakeoverState): void {
  saveTakeoverState(state)
  syncTeamShiftList(state)
}

function contextOf(ctx?: Partial<ActorContext>): ActorContext | undefined {
  return ctx ? { phoneId: ctx.phoneId ?? DUTY_PHONE_ID, operator: ctx.operator ?? '', credential: ctx.credential } : undefined
}

/* ---------------- 会话 / 场景 ---------------- */

export function currentSession(): ActorContext {
  return resolveActor(loadTakeoverState())
}

export function switchSession(patch: Partial<ActorContext>): GuardResult<ActorContext> {
  const state = loadTakeoverState()
  const result = domainSwitchSession(state, patch)
  if (result.ok) commit(state)
  return result
}

export function resetScenario(phase: ScenarioPhase = 'after'): GuardTakeoverState {
  const state = resetTakeoverState(phase)
  syncTeamShiftList(state)
  return state
}

export function reopenPhone(): GuardResult<GuardTakeoverState> {
  const state = reloadTakeoverState()
  syncTeamShiftList(state)
  return { ok: true, message: `值守手机 ${state.phoneId} 已重开，本机留存的受理号、回执与授权状态均已恢复。`, data: state }
}

export function clearScenario(): void {
  clearTakeoverStorage()
}

/* ---------------- 授权查询 ---------------- */

export function getGrants(state: GuardTakeoverState = loadTakeoverState()) {
  return state.grants
}

export function checkRegionAuthority(region: RegionCode, ctx?: Partial<ActorContext>): GuardResult {
  return authorizeRegionWrite(loadTakeoverState(), region, contextOf(ctx))
}

/* ---------------- 警戒接管单 / 接管授权回执 ---------------- */

export function createTakeoverOrder(input: CreateOrderInput, ctx?: Partial<ActorContext>): GuardResult<TakeoverOrder> {
  const state = loadTakeoverState()
  const result = domainCreateOrder(state, input, contextOf(ctx))
  if (result.ok) commit(state)
  return result
}

export function confirmTakeoverOrder(orderNo: string, confirmer?: string): GuardResult<AuthReceipt> {
  const state = loadTakeoverState()
  const result = domainConfirmOrder(state, orderNo, confirmer)
  if (result.ok) commit(state)
  return result
}

export function listOrders(): TakeoverOrder[] {
  return loadTakeoverState().orders
}

export function listAuthorizationReceipts(): AuthReceipt[] {
  return [...loadTakeoverState().authReceipts].sort((a, b) => b.signedAt.localeCompare(a.signedAt))
}

/* ---------------- 班组换岗清单 ---------------- */

export function listShiftHandover(filter: { region?: RegionCode | 'ALL'; keyword?: string } = {}): ShiftHandover[] {
  return listHandovers(loadTakeoverState(), filter)
}

export function getShiftHandover(acceptNo: string): ShiftHandover | undefined {
  return loadTakeoverState().handovers.find((item) => item.acceptNo === acceptNo)
}

export function acceptShiftHandover(
  input: { region: RegionCode; title?: string; acceptNo?: string },
  ctx?: Partial<ActorContext>,
): GuardResult<ShiftHandover> {
  const state = loadTakeoverState()
  const result = domainAcceptHandover(state, input, contextOf(ctx))
  if (result.ok) commit(state)
  return result
}

/** 通用签发：甲旧页面签 B50（北区）这类跨授权操作会在此被明确拒绝。 */
export function issueShiftReceipt(
  acceptNo: string,
  ctx?: Partial<ActorContext>,
  options: { path?: 'normal' | 'original-continue' | 'reverify' } = {},
): GuardResult<ShiftReceipt> {
  const state = loadTakeoverState()
  const result = domainIssueReceipt(state, acceptNo, contextOf(ctx), options)
  if (result.ok) commit(state)
  return result
}

/** B49 路径一：凭原受理号继续签发（实际签出人=当前北区有效授权人乙）。 */
export function continueWithOriginalAcceptNo(
  acceptNo: string,
  ctx?: Partial<ActorContext>,
): GuardResult<ShiftReceipt> {
  const state = loadTakeoverState()
  const result = domainContinueOriginal(state, acceptNo, contextOf(ctx))
  if (result.ok) commit(state)
  return result
}

/** B49 路径二：从原受理恢复到乙名下重验并签发。 */
export function reverifyUnderCurrentHolder(
  acceptNo: string,
  ctx?: Partial<ActorContext>,
): GuardResult<ShiftReceipt> {
  const state = loadTakeoverState()
  const result = domainReverify(state, acceptNo, contextOf(ctx))
  if (result.ok) commit(state)
  return result
}

export function deliverLateHandoverResult(acceptNo: string): GuardResult<ShiftHandover> {
  const state = loadTakeoverState()
  const result = domainDeliverLate(state, acceptNo)
  if (result.ok) commit(state)
  return result
}

export function disposeLegacyHandover(
  acceptNo: string,
  decision: LegacyDecision,
  ctx?: Partial<ActorContext>,
): GuardResult<ShiftHandover> {
  const state = loadTakeoverState()
  const result = domainDisposeLegacy(state, acceptNo, decision, contextOf(ctx))
  if (result.ok) commit(state)
  return result
}

/* ---------------- 回执查询 / 审计 ---------------- */

export function listShiftReceipts(filter: { region?: RegionCode | 'ALL'; keyword?: string } = {}): ShiftReceipt[] {
  return domainListShiftReceipts(loadTakeoverState(), filter)
}

export function auditAcceptNo(acceptNo: string): AcceptAudit | null {
  return domainAuditAcceptNo(loadTakeoverState(), acceptNo)
}

export function queryRegionHistory(region: RegionCode) {
  return domainQueryRegionHistory(loadTakeoverState(), region)
}

export function listWritebacks() {
  return [...loadTakeoverState().writebacks].sort((a, b) => b.id - a.id)
}

export function listEvents() {
  return [...loadTakeoverState().events].sort((a, b) => b.id - a.id)
}

/* ---------------- 浏览器内验收钩子 ---------------- */

const api = {
  version: 1,
  storageKey: 'rescue-logger:guard-takeover:v1',
  getState: getTakeoverState,
  getTakeoverState,
  currentSession,
  switchSession,
  resetScenario,
  reopenPhone,
  clearScenario,
  getGrants,
  checkRegionAuthority,
  createTakeoverOrder,
  confirmTakeoverOrder,
  listOrders,
  listAuthorizationReceipts,
  listShiftHandover,
  getShiftHandover,
  acceptShiftHandover,
  issueShiftReceipt,
  continueWithOriginalAcceptNo,
  reverifyUnderCurrentHolder,
  deliverLateHandoverResult,
  disposeLegacyHandover,
  listShiftReceipts,
  auditAcceptNo,
  queryRegionHistory,
  listWritebacks,
  listEvents,
  syncTeamShiftList,
  constants: { DUTY_PHONE_ID, REGION_LIST },
}

if (typeof window !== 'undefined') {
  const target = window as unknown as Record<string, unknown>
  target.__GUARD_TAKEOVER__ = api
}
// 非浏览器环境（Node 验收脚本）同样挂载到 globalThis，便于直接驱动服务层。
;(globalThis as unknown as Record<string, unknown>).__GUARD_TAKEOVER__ = api

export type GuardTakeoverApi = typeof api
