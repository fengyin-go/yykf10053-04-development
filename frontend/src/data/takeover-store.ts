import { buildScenarioState, type GuardTakeoverState, type ScenarioPhase } from '@/domain/guard-takeover'

/**
 * 警戒接管领域的独立持久化切片。
 * 与通用工作台的 `rescue-logger:entries`（各模块 EntryRow）分开存放，
 * 但授权回写会通过 local-service 的 team 行落回 `rescue-logger:entries`。
 */
const TAKEOVER_STORAGE_KEY = 'rescue-logger:guard-takeover:v1'

let cache: GuardTakeoverState | null = null

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function isState(value: unknown): value is GuardTakeoverState {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<GuardTakeoverState>
  return Array.isArray(candidate.grants) && Array.isArray(candidate.handovers) && candidate.version === 1
}

export function takeoverStorageKey(): string {
  return TAKEOVER_STORAGE_KEY
}

export function loadTakeoverState(): GuardTakeoverState {
  if (cache !== null) return cache
  const seed = buildScenarioState('after')
  if (typeof window === 'undefined' || !window.localStorage) {
    cache = clone(seed)
    return cache
  }
  const raw = window.localStorage.getItem(TAKEOVER_STORAGE_KEY)
  if (!raw) {
    cache = seed
    window.localStorage.setItem(TAKEOVER_STORAGE_KEY, JSON.stringify(cache))
    return cache
  }
  try {
    const parsed = JSON.parse(raw) as unknown
    if (isState(parsed)) {
      // 兼容后续版本：以播种结构兜底缺失数组。
      cache = { ...clone(seed), ...parsed }
      return cache
    }
  } catch {
    // 数据损坏时重新播种题述场景。
  }
  cache = seed
  window.localStorage.setItem(TAKEOVER_STORAGE_KEY, JSON.stringify(cache))
  return cache
}

export function saveTakeoverState(state: GuardTakeoverState): void {
  cache = state
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(TAKEOVER_STORAGE_KEY, JSON.stringify(state))
  }
}

/** 丢弃内存缓存并从 localStorage 重新读取（模拟值守手机重开）。 */
export function reloadTakeoverState(): GuardTakeoverState {
  cache = null
  return loadTakeoverState()
}

export function resetTakeoverState(phase: ScenarioPhase = 'after'): GuardTakeoverState {
  const state = buildScenarioState(phase)
  saveTakeoverState(state)
  return state
}

/** 供测试 / 外部验收脚本直接清空该切片。 */
export function clearTakeoverStorage(): void {
  cache = null
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(TAKEOVER_STORAGE_KEY)
  }
}
