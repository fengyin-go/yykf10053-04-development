/**
 * 区域管控 · 警戒接管与接管授权回执领域模型。
 *
 * 题述场景的不变量：
 * 1. 同一台值守手机（N12）换了本区责任人；新事项按区域归属决定经办权。
 * 2. 每个警戒区有且仅有一份「当前有效」的区域授权（区域凭据），授权覆盖
 *    当前班组与警戒区；跨班组 / 跨区提交必须核对该区自己的授权，无权即拒绝。
 * 3. 警戒接管单经「区域确认」后签发接管授权回执，授权结果回写班组换岗清单。
 * 4. 已签出的换岗回执不可改，且永久保留「签出时负责人 + 区域」快照。
 * 5. 接管北区不转移南区权限：乙不能新签南区换岗，甲仍可办理南区。
 * 6. 甲受理、未发回执的北区 B49，在乙接管后可凭原受理号继续签发，
 *    或从原受理恢复到乙名下重验；实际签出人按完成时的有效授权记录为乙。
 */

export type RegionCode = 'NORTH' | 'SOUTH'
export type PersonKey = 'JIA' | 'YI'
export type ScenarioPhase = 'after' | 'before'

export interface RegionInfo {
  code: RegionCode
  name: string
  teamId: string
  teamName: string
}

export const DUTY_PHONE_ID = 'N12'

export const REGIONS: Record<RegionCode, RegionInfo> = {
  NORTH: { code: 'NORTH', name: '北区', teamId: 'TEAM-NORTH', teamName: '北区班组' },
  SOUTH: { code: 'SOUTH', name: '南区', teamId: 'TEAM-SOUTH', teamName: '南区班组' },
}

export const REGION_LIST: RegionInfo[] = [REGIONS.NORTH, REGIONS.SOUTH]

export const PERSON_NAMES: Record<PersonKey, string> = {
  JIA: '甲',
  YI: '乙',
}

/** 题述固定时序（2026-12-06 白班），用于播种可查询的接管时间与历史回执。 */
export const SCENARIO_TIMELINE = {
  dutyStart: '2026-12-06 07:00:00',
  b41Accepted: '2026-12-06 07:20:10',
  s21Accepted: '2026-12-06 07:30:00',
  b41Signed: '2026-12-06 07:42:05',
  s21Signed: '2026-12-06 07:51:30',
  b42Accepted: '2026-12-06 07:10:00',
  b42Signed: '2026-12-06 07:58:20',
  s22Accepted: '2026-12-06 07:35:00',
  s22Signed: '2026-12-06 08:02:44',
  b48Accepted: '2026-12-06 08:05:12',
  b49Accepted: '2026-12-06 08:12:40',
  b50Accepted: '2026-12-06 08:20:15',
  takeoverCreated: '2026-12-06 08:55:00',
  takeoverAccepted: '2026-12-06 08:56:00',
  takeoverAt: '2026-12-06 09:05:00',
  lateResult: '2026-12-06 09:12:00',
} as const

export interface ActorContext {
  /** 值守手机编号，题述为 N12。 */
  phoneId: string
  /** 当前页面 / 手机上的值守人姓名（甲 / 乙）。 */
  operator: string
  /** 可选：显式区域凭据，提供时必须与该区有效凭据一致。 */
  credential?: string
}

export interface GuardResult<T = unknown> {
  ok: boolean
  code?: 'FORBIDDEN' | 'NOT_FOUND' | 'INVALID' | 'CONFLICT'
  message: string
  data?: T
}

export function ok<T>(message: string, data?: T): GuardResult<T> {
  return { ok: true, message, data }
}

export function fail<T = unknown>(
  code: GuardResult['code'],
  message: string,
  data?: T,
): GuardResult<T> {
  return { ok: false, code, message, data }
}

export type Clock = () => string

export function formatDateTime(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export const defaultClock: Clock = () => formatDateTime(new Date())

/** 把 JIA/Yi/甲/乙 等写法归一到题述姓名。 */
export function normalizePerson(value: string | undefined | null): string {
  const text = String(value ?? '').trim()
  if (!text) return ''
  const lower = text.toLowerCase()
  if (text === '甲' || lower === 'jia' || text === '甲班长') return '甲'
  if (text === '乙' || lower === 'yi' || text === '乙班长') return '乙'
  return text
}

export function personKeyOf(name: string): PersonKey | undefined {
  const normalized = normalizePerson(name)
  if (normalized === '甲') return 'JIA'
  if (normalized === '乙') return 'YI'
  return undefined
}

export interface RegionGrant {
  grantNo: string
  phoneId: string
  region: RegionCode
  regionName: string
  teamId: string
  teamName: string
  holder: string
  status: '有效' | '已移交'
  credential: string
  grantedAt: string
  handedOverAt?: string
  orderNo?: string
  receiptNo?: string
}

export type OrderStatus = '已受理' | '区域已确认' | '已完成'

export interface LegacyDisposition {
  acceptNo: string
  decision: 'continue' | 'transfer'
  decisionLabel: string
  by: string
  at: string
  receiptNo: string
}

export interface TakeoverOrder {
  orderNo: string
  title: string
  phoneId: string
  region: RegionCode
  regionName: string
  teamId: string
  teamName: string
  fromHolder: string
  toHolder: string
  fromCredential: string
  toCredential: string
  status: OrderStatus
  createdAt: string
  acceptedAt?: string
  confirmedAt?: string
  /** 乙接管时间（授权生效时间），审计 B49 时回查。 */
  takeoverAt?: string
  issuedAt?: string
  receiptNo?: string
  confirmer?: string
  note?: string
  legacyDispositions: LegacyDisposition[]
}

export interface AuthReceipt {
  receiptNo: string
  kind: '接管授权回执'
  orderNo: string
  phoneId: string
  region: RegionCode
  regionName: string
  teamId: string
  teamName: string
  fromHolder: string
  toHolder: string
  credential: string
  signedAt: string
  signer: string
  status: '已签发'
  immutable: true
  summary: string
}

export type HandoverStatus =
  | '已受理'
  | '待签发'
  | '已转交'
  | '重验中'
  | '重验完成'
  | '已签发'
  | '已撤回'

export type IssuePath = 'normal' | 'original-continue' | 'reverify'

export interface HandoverEvent {
  at: string
  action: string
  by: string
  detail?: string
}

export interface ShiftHandover {
  id: number
  /** 受理号，题述 B48 / B49 / B50 / S21。 */
  acceptNo: string
  region: RegionCode
  regionName: string
  teamId: string
  teamName: string
  title: string
  /** 原始受理人（B49 为甲）。 */
  acceptor: string
  /** 受理 / 办理所在值守手机。 */
  phoneId?: string
  acceptedAt: string
  status: HandoverStatus
  /** 签出时回填：实际签出人。 */
  signer?: string
  signedAt?: string
  /** 签出时区域快照。 */
  signerRegion?: string
  receiptNo?: string
  path?: IssuePath
  /** 重验来源受理号。 */
  originAcceptNo?: string
  /** 转交后的当前承办人。 */
  assignee?: string
  disposition?: 'continue' | 'transfer'
  dispositionLabel?: string
  disposedBy?: string
  disposedAt?: string
  lateResultArrivedAt?: string
  lateResult?: string
  note?: string
  history: HandoverEvent[]
}

export interface ShiftReceipt {
  receiptNo: string
  kind: '换岗回执'
  acceptNo: string
  region: RegionCode
  regionName: string
  teamId: string
  teamName: string
  /** 受理人快照。 */
  acceptor: string
  /** 实际签出人快照（签出时负责人）。 */
  signer: string
  signedAt: string
  /** 签出时区域快照。 */
  signerRegion: string
  phoneId: string
  path: IssuePath
  reverifyOf?: string
  status: '已签发'
  immutable: true
}

export interface WritebackRecord {
  id: number
  at: string
  targetModule: 'team'
  targetKey: string
  teamId: string
  regionName: string
  holder: string
  orderNo?: string
  receiptNo?: string
  acceptNo?: string
  summary: string
}

export interface AuditEvent {
  id: number
  at: string
  type: string
  message: string
  actor?: string
}

export interface GuardTakeoverState {
  version: 1
  phoneId: string
  session: ActorContext
  grants: RegionGrant[]
  orders: TakeoverOrder[]
  authReceipts: AuthReceipt[]
  handovers: ShiftHandover[]
  shiftReceipts: ShiftReceipt[]
  writebacks: WritebackRecord[]
  events: AuditEvent[]
  seq: number
}

export interface AcceptAudit {
  acceptNo: string
  regionName: string
  teamName: string
  acceptor: string
  status: string
  actualSigner: string | null
  signedAt: string | null
  signerRegion: string | null
  receiptNo: string | null
  path: IssuePath | null
  takeoverAt: string | null
  newHolder: string | null
  orderNo: string | null
  authReceiptNo: string | null
  resolution: 'issued' | 'reverify' | 'pending'
}

/* ------------------------------------------------------------------ */
/* 场景播种                                                            */
/* ------------------------------------------------------------------ */

function event(id: number, at: string, type: string, message: string, actor?: string): AuditEvent {
  return { id, at, type, message, actor }
}

function handover(partial: ShiftHandover): ShiftHandover {
  return { ...partial, history: partial.history ?? [] }
}

/**
 * 构造题述场景。
 * - after：默认基线——乙已在 09:05 接管北区（接管单 + 接管授权回执齐备），
 *   南区仍由甲负责；B48/B49/B50 均为甲受理、未发回执。
 * - before：接管前时序——甲同时持有北区、南区有效授权，尚无接管单，
 *   供完整演练「发起警戒接管单 → 区域确认 → 签发接管授权回执 → 回写清单」。
 */
export function buildScenarioState(phase: ScenarioPhase = 'after'): GuardTakeoverState {
  const t = SCENARIO_TIMELINE
  const base: GuardTakeoverState = {
    version: 1,
    phoneId: DUTY_PHONE_ID,
    session: { phoneId: DUTY_PHONE_ID, operator: phase === 'after' ? '乙' : '甲' },
    grants: [],
    orders: [],
    authReceipts: [],
    handovers: [
      handover({
        id: 1,
        acceptNo: 'B41',
        region: 'NORTH',
        regionName: '北区',
        teamId: 'TEAM-NORTH',
        teamName: '北区班组',
        title: '北区早班换岗',
        acceptor: '甲',
        acceptedAt: t.b41Accepted,
        status: '已签发',
        signer: '甲',
        signedAt: t.b41Signed,
        signerRegion: '北区',
        receiptNo: 'HG-B41-01',
        path: 'normal',
        note: '乙接管前甲签出的北区历史回执。',
        history: [
          { at: t.b41Accepted, action: '受理换岗', by: '甲', detail: '受理号 B41' },
          { at: t.b41Signed, action: '签发换岗回执 HG-B41-01', by: '甲', detail: '签出时区域：北区' },
        ],
      }),
      handover({
        id: 2,
        acceptNo: 'B42',
        region: 'NORTH',
        regionName: '北区',
        teamId: 'TEAM-NORTH',
        teamName: '北区班组',
        title: '北区夜间交接补录',
        acceptor: '甲',
        acceptedAt: t.b42Accepted,
        status: '已签发',
        signer: '甲',
        signedAt: t.b42Signed,
        signerRegion: '北区',
        receiptNo: 'HG-B42-01',
        path: 'normal',
        history: [
          { at: t.b42Accepted, action: '受理换岗', by: '甲', detail: '受理号 B42' },
          { at: t.b42Signed, action: '签发换岗回执 HG-B42-01', by: '甲', detail: '签出时区域：北区' },
        ],
      }),
      handover({
        id: 3,
        acceptNo: 'S21',
        region: 'SOUTH',
        regionName: '南区',
        teamId: 'TEAM-SOUTH',
        teamName: '南区班组',
        title: '南区早班换岗',
        acceptor: '甲',
        acceptedAt: t.s21Accepted,
        status: '已签发',
        signer: '甲',
        signedAt: t.s21Signed,
        signerRegion: '南区',
        receiptNo: 'HG-S21-01',
        path: 'normal',
        note: '南区未换人，仍由甲签出的历史回执。',
        history: [
          { at: t.s21Accepted, action: '受理换岗', by: '甲', detail: '受理号 S21' },
          { at: t.s21Signed, action: '签发换岗回执 HG-S21-01', by: '甲', detail: '签出时区域：南区' },
        ],
      }),
      handover({
        id: 4,
        acceptNo: 'S22',
        region: 'SOUTH',
        regionName: '南区',
        teamId: 'TEAM-SOUTH',
        teamName: '南区班组',
        title: '南区警戒巡查换岗',
        acceptor: '甲',
        acceptedAt: t.s22Accepted,
        status: '已签发',
        signer: '甲',
        signedAt: t.s22Signed,
        signerRegion: '南区',
        receiptNo: 'HG-S22-01',
        path: 'normal',
        history: [
          { at: t.s22Accepted, action: '受理换岗', by: '甲', detail: '受理号 S22' },
          { at: t.s22Signed, action: '签发换岗回执 HG-S22-01', by: '甲', detail: '签出时区域：南区' },
        ],
      }),
      handover({
        id: 5,
        acceptNo: 'B48',
        region: 'NORTH',
        regionName: '北区',
        teamId: 'TEAM-NORTH',
        teamName: '北区班组',
        title: '甲的北区班组交接（已受理，签发回执尚未确认）',
        acceptor: '甲',
        acceptedAt: t.b48Accepted,
        status: '已受理',
        note: '受理已成功，但签发回执尚未确认；乙接管后，甲的旧交接结果才迟到。',
        history: [
          { at: t.b48Accepted, action: '受理班组交接', by: '甲', detail: '受理号 B48，等待签发回执确认' },
        ],
      }),
      handover({
        id: 6,
        acceptNo: 'B49',
        region: 'NORTH',
        regionName: '北区',
        teamId: 'TEAM-NORTH',
        teamName: '北区班组',
        title: '甲的北区 B49 先受理、未发回执',
        acceptor: '甲',
        acceptedAt: t.b49Accepted,
        status: '已受理',
        note: '手机重开后可凭原受理号 B49 接着完成签发，或从原受理恢复到乙名下重验。',
        history: [
          { at: t.b49Accepted, action: '受理换岗', by: '甲', detail: '受理号 B49，未发回执' },
        ],
      }),
      handover({
        id: 7,
        acceptNo: 'B50',
        region: 'NORTH',
        regionName: '北区',
        teamId: 'TEAM-NORTH',
        teamName: '北区班组',
        title: '北区另一笔待办（待签发）',
        acceptor: '甲',
        acceptedAt: t.b50Accepted,
        status: '待签发',
        note: '甲的旧页面在乙接管后尝试新签此笔，必须被授权校验明确拒绝。',
        history: [
          { at: t.b50Accepted, action: '受理待办', by: '甲', detail: '受理号 B50，待签发' },
        ],
      }),
    ],
    shiftReceipts: [
      {
        receiptNo: 'HG-B41-01', kind: '换岗回执', acceptNo: 'B41', region: 'NORTH', regionName: '北区',
        teamId: 'TEAM-NORTH', teamName: '北区班组', acceptor: '甲', signer: '甲', signedAt: t.b41Signed,
        signerRegion: '北区', phoneId: DUTY_PHONE_ID, path: 'normal', status: '已签发', immutable: true,
      },
      {
        receiptNo: 'HG-B42-01', kind: '换岗回执', acceptNo: 'B42', region: 'NORTH', regionName: '北区',
        teamId: 'TEAM-NORTH', teamName: '北区班组', acceptor: '甲', signer: '甲', signedAt: t.b42Signed,
        signerRegion: '北区', phoneId: DUTY_PHONE_ID, path: 'normal', status: '已签发', immutable: true,
      },
      {
        receiptNo: 'HG-S21-01', kind: '换岗回执', acceptNo: 'S21', region: 'SOUTH', regionName: '南区',
        teamId: 'TEAM-SOUTH', teamName: '南区班组', acceptor: '甲', signer: '甲', signedAt: t.s21Signed,
        signerRegion: '南区', phoneId: DUTY_PHONE_ID, path: 'normal', status: '已签发', immutable: true,
      },
      {
        receiptNo: 'HG-S22-01', kind: '换岗回执', acceptNo: 'S22', region: 'SOUTH', regionName: '南区',
        teamId: 'TEAM-SOUTH', teamName: '南区班组', acceptor: '甲', signer: '甲', signedAt: t.s22Signed,
        signerRegion: '南区', phoneId: DUTY_PHONE_ID, path: 'normal', status: '已签发', immutable: true,
      },
    ],
    writebacks: [],
    events: [
      event(1, t.dutyStart, 'DUTY_START', '值守手机 N12 开班：甲同时持有北区、南区区域凭据。', '甲'),
      event(2, t.b49Accepted, 'ACCEPT', '北区 B49 已受理（受理人甲），尚未签发回执。', '甲'),
      event(3, t.b48Accepted, 'ACCEPT', '北区 B48 班组交接已受理，签发回执尚未确认。', '甲'),
    ],
    seq: 100,
  }

  // 甲在南区的有效授权在两个阶段都存在（南区始终未换人）。
  base.grants.push({
    grantNo: 'QUAN-N12-SOUTH-JIA',
    phoneId: DUTY_PHONE_ID,
    region: 'SOUTH',
    regionName: '南区',
    teamId: 'TEAM-SOUTH',
    teamName: '南区班组',
    holder: '甲',
    status: '有效',
    credential: 'CRED-N12-南区-甲',
    grantedAt: t.dutyStart,
  })

  if (phase === 'before') {
    base.grants.unshift({
      grantNo: 'QUAN-N12-NORTH-JIA',
      phoneId: DUTY_PHONE_ID,
      region: 'NORTH',
      regionName: '北区',
      teamId: 'TEAM-NORTH',
      teamName: '北区班组',
      holder: '甲',
      status: '有效',
      credential: 'CRED-N12-北区-甲',
      grantedAt: t.dutyStart,
    })
    base.events.push(event(4, t.b50Accepted, 'ACCEPT', '北区 B50 待办已受理，等待签发。', '甲'))
    return base
  }

  // after：北区已完成 甲 → 乙 的警戒接管。
  const orderNo = 'JG-N12-NORTH-001'
  const receiptNo = 'JGAZ-20261206-001'
  base.grants.unshift({
    grantNo: 'QUAN-N12-NORTH-JIA',
    phoneId: DUTY_PHONE_ID,
    region: 'NORTH',
    regionName: '北区',
    teamId: 'TEAM-NORTH',
    teamName: '北区班组',
    holder: '甲',
    status: '已移交',
    credential: 'CRED-N12-北区-甲',
    grantedAt: t.dutyStart,
    handedOverAt: t.takeoverAt,
    orderNo,
    receiptNo,
  })
  base.grants.splice(1, 0, {
    grantNo: 'QUAN-N12-NORTH-YI',
    phoneId: DUTY_PHONE_ID,
    region: 'NORTH',
    regionName: '北区',
    teamId: 'TEAM-NORTH',
    teamName: '北区班组',
    holder: '乙',
    status: '有效',
    credential: 'CRED-N12-北区-乙',
    grantedAt: t.takeoverAt,
    orderNo,
    receiptNo,
  })

  const order: TakeoverOrder = {
    orderNo,
    title: '警戒接管单',
    phoneId: DUTY_PHONE_ID,
    region: 'NORTH',
    regionName: '北区',
    teamId: 'TEAM-NORTH',
    teamName: '北区班组',
    fromHolder: '甲',
    toHolder: '乙',
    fromCredential: 'CRED-N12-北区-甲',
    toCredential: 'CRED-N12-北区-乙',
    status: '已完成',
    createdAt: t.takeoverCreated,
    acceptedAt: t.takeoverAccepted,
    confirmedAt: t.takeoverAt,
    takeoverAt: t.takeoverAt,
    issuedAt: t.takeoverAt,
    receiptNo,
    confirmer: '区域管控值班员',
    note: '同一台值守手机 N12 换发北区责任人：甲移交北区警戒，乙接管北区；接管范围仅限北区，南区仍由甲负责，乙不得新签南区换岗。',
    legacyDispositions: [],
  }
  base.orders.push(order)
  base.authReceipts.push({
    receiptNo,
    kind: '接管授权回执',
    orderNo,
    phoneId: DUTY_PHONE_ID,
    region: 'NORTH',
    regionName: '北区',
    teamId: 'TEAM-NORTH',
    teamName: '北区班组',
    fromHolder: '甲',
    toHolder: '乙',
    credential: 'CRED-N12-北区-乙',
    signedAt: t.takeoverAt,
    signer: '区域管控值班员',
    status: '已签发',
    immutable: true,
    summary: `值守手机 N12 北区警戒接管授权：${t.takeoverAt} 起北区（北区班组）负责人由甲变更为乙，授予区域凭据 CRED-N12-北区-乙；南区授权不受影响，仍归甲。`,
  })
  base.writebacks.push(
    {
      id: 1,
      at: t.takeoverAt,
      targetModule: 'team',
      targetKey: 'team',
      teamId: 'TEAM-NORTH',
      regionName: '北区',
      holder: '乙',
      orderNo,
      receiptNo,
      summary: '区域确认的授权结果回写班组换岗清单：北区班组当前负责人更新为乙，关联警戒接管单 JG-N12-NORTH-001 / 接管授权回执 JGAZ-20261206-001。',
    },
    {
      id: 2,
      at: t.takeoverAt,
      targetModule: 'team',
      targetKey: 'team',
      teamId: 'TEAM-SOUTH',
      regionName: '南区',
      holder: '甲',
      summary: '南区未纳入本次接管：南区班组负责人仍为甲，区域凭据 CRED-N12-南区-甲 保持有效。',
    },
  )
  base.events.push(
    event(4, t.takeoverCreated, 'TAKEOVER_CREATE', '甲就北区发起警戒接管单 JG-N12-NORTH-001（手机 N12）。', '甲'),
    event(5, t.takeoverAt, 'REGION_CONFIRM', '区域确认通过，签发接管授权回执 JGAZ-20261206-001，乙接管北区（接管时间 2026-12-06 09:05:00）。', '区域管控值班员'),
    event(6, t.takeoverAt, 'WRITEBACK', '授权结果回写班组换岗清单：北区班组负责人=乙；南区班组负责人仍=甲。', '系统'),
    event(7, t.b50Accepted, 'ACCEPT', '北区 B50 待办已受理（受理人甲），等待签发。', '甲'),
  )
  return base
}

/* ------------------------------------------------------------------ */
/* 授权校验                                                            */
/* ------------------------------------------------------------------ */

export function resolveActor(state: GuardTakeoverState, ctx?: Partial<ActorContext>): ActorContext {
  return {
    phoneId: ctx?.phoneId?.trim() || state.phoneId || DUTY_PHONE_ID,
    operator: normalizePerson(ctx?.operator ?? state.session.operator) || state.session.operator,
    credential: ctx?.credential,
  }
}

/** 返回某区域当前有效授权（必须同时匹配手机与值守人）。 */
export function activeGrantFor(
  state: GuardTakeoverState,
  region: RegionCode,
  ctx?: ActorContext,
): RegionGrant | undefined {
  const operator = normalizePerson(ctx?.operator ?? state.session.operator)
  const phoneId = ctx?.phoneId ?? state.phoneId
  return state.grants.find(
    (grant) =>
      grant.region === region &&
      grant.status === '有效' &&
      grant.holder === operator &&
      grant.phoneId === phoneId,
  )
}

/**
 * 写操作前的区域授权闸门。任何跨区 / 跨班组提交都走这里。
 * 失败消息必须明确「拒绝」并说明该区当前授权归属。
 */
export function authorizeRegionWrite(
  state: GuardTakeoverState,
  region: RegionCode,
  ctx?: ActorContext,
): GuardResult<RegionGrant> {
  const actor = resolveActor(state, ctx)
  const info = REGIONS[region]
  const grant = activeGrantFor(state, region, actor)
  if (grant) {
    if (actor.credential && actor.credential !== grant.credential) {
      return fail(
        'FORBIDDEN',
        `跨区越权拒绝：${actor.operator} 提交的区域凭据与${info.name}当前有效凭据 ${grant.credential} 不一致，核对该区自己的授权失败。`,
      )
    }
    return ok(
      `授权核对通过：${actor.operator} 持有${info.name}（${info.teamName}）当前有效授权 ${grant.credential}，可经办${info.name}换岗。`,
      grant,
    )
  }

  const active = state.grants.filter((item) => item.region === region && item.status === '有效')
  const handed = state.grants.find(
    (item) => item.region === region && item.holder === actor.operator && item.status === '已移交',
  )
  const current = active[0]

  if (handed) {
    return fail(
      'FORBIDDEN',
      `跨区越权拒绝：当前值守人「${actor.operator}」在${info.name}的授权已交出——${handed.handedOverAt ?? ''} 起${info.name}由「${current?.holder ?? '新任负责人'}」接管` +
        `（警戒接管单 ${handed.orderNo ?? '—'}，接管授权回执 ${handed.receiptNo ?? '—'}，接管时间 ${current?.grantedAt ?? handed.handedOverAt ?? '—'}）。` +
        `已交出的旧回执只能查看，不能再新签${info.name}换岗；后续操作请使用自己区域的有效凭据。`,
    )
  }
  if (current) {
    return fail(
      'FORBIDDEN',
      `跨区越权拒绝：当前值守人「${actor.operator}」不持有${info.name}的有效授权；${info.name}（${info.teamName}）当前负责人为「${current.holder}」` +
        `（区域凭据 ${current.credential}，生效时间 ${current.grantedAt}）。跨班组提交必须核对该区自己的授权，无权操作。`,
    )
  }
  return fail('FORBIDDEN', `跨区越权拒绝：${info.name}当前没有有效区域授权，不能办理换岗。`)
}

/* ------------------------------------------------------------------ */
/* 编号与查询                                                          */
/* ------------------------------------------------------------------ */

export function nextAcceptNo(state: GuardTakeoverState, region: RegionCode): string {
  const prefix = region === 'NORTH' ? 'B' : 'S'
  let max = 0
  for (const item of state.handovers) {
    const match = new RegExp(`^${prefix}(\\d+)`).exec(item.acceptNo)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `${prefix}${max + 1}`
}

export function nextOrderNo(state: GuardTakeoverState, region: RegionCode): string {
  const seq = state.orders.filter((order) => order.region === region).length + 1
  return `JG-${DUTY_PHONE_ID}-${region}-${String(seq).padStart(3, '0')}`
}

export function nextAuthReceiptNo(state: GuardTakeoverState, at: string): string {
  const day = at.slice(0, 10).replace(/-/g, '')
  const seq = state.authReceipts.length + 1
  return `JGAZ-${day}-${String(seq).padStart(3, '0')}`
}

export function findHandover(state: GuardTakeoverState, acceptNo: string): ShiftHandover | undefined {
  const key = String(acceptNo ?? '').trim()
  return state.handovers.find((item) => item.acceptNo === key)
}

export function latestCompletedOrder(
  state: GuardTakeoverState,
  region: RegionCode,
): TakeoverOrder | undefined {
  return state.orders
    .filter((order) => order.region === region && order.status === '已完成')
    .sort((a, b) => String(b.takeoverAt ?? b.issuedAt ?? b.createdAt).localeCompare(String(a.takeoverAt ?? a.issuedAt ?? a.createdAt)))[0]
}

export function appendEvent(
  state: GuardTakeoverState,
  type: string,
  message: string,
  actor?: string,
  at?: string,
): AuditEvent {
  state.seq += 1
  const record: AuditEvent = { id: state.seq, at: at ?? defaultClock(), type, message, actor }
  state.events.push(record)
  return record
}

function pushHistory(h: ShiftHandover, at: string, action: string, by: string, detail?: string): void {
  h.history.push({ at, action, by, detail })
}

function addWriteback(
  state: GuardTakeoverState,
  at: string,
  teamId: string,
  regionName: string,
  holder: string,
  summary: string,
  refs: { orderNo?: string; receiptNo?: string; acceptNo?: string } = {},
): WritebackRecord {
  state.seq += 1
  const record: WritebackRecord = {
    id: state.seq,
    at,
    targetModule: 'team',
    targetKey: 'team',
    teamId,
    regionName,
    holder,
    ...refs,
    summary,
  }
  state.writebacks.push(record)
  return record
}

/* ------------------------------------------------------------------ */
/* 会话                                                                */
/* ------------------------------------------------------------------ */

export function switchSession(
  state: GuardTakeoverState,
  patch: Partial<ActorContext>,
  clock: Clock = defaultClock,
): GuardResult<ActorContext> {
  const next = resolveActor(state, patch)
  state.session = next
  appendEvent(state, 'SESSION', `值守页面身份切换为：手机 ${next.phoneId} / 值守人 ${next.operator}。`, next.operator, clock())
  return ok(`当前值守身份：${next.phoneId} · ${next.operator}`, next)
}

/* ------------------------------------------------------------------ */
/* 警戒接管单 → 区域确认 → 接管授权回执                                 */
/* ------------------------------------------------------------------ */

export interface CreateOrderInput {
  region: RegionCode
  toHolder: string
  note?: string
  phoneId?: string
}

export function createTakeoverOrder(
  state: GuardTakeoverState,
  input: CreateOrderInput,
  ctx?: ActorContext,
  clock: Clock = defaultClock,
): GuardResult<TakeoverOrder> {
  const actor = resolveActor(state, ctx)
  const region = input.region
  if (!REGIONS[region]) return fail('INVALID', `未知警戒区域：${String(region)}`)
  const toHolder = normalizePerson(input.toHolder)
  if (!toHolder) return fail('INVALID', '请填写接管人（乙）。')
  const outgoing = activeGrantFor(state, region, actor) ?? state.grants.find(
    (grant) => grant.region === region && grant.status === '有效',
  )
  if (!outgoing) {
    return fail('INVALID', `${REGIONS[region].name}当前没有有效负责人授权，无法发起警戒接管单。`)
  }
  if (toHolder === outgoing.holder) {
    return fail('INVALID', `接管人与当前${REGIONS[region].name}负责人同为「${toHolder}」，无需交接。`)
  }
  const at = clock()
  const orderNo = nextOrderNo(state, region)
  const order: TakeoverOrder = {
    orderNo,
    title: '警戒接管单',
    phoneId: actor.phoneId,
    region,
    regionName: REGIONS[region].name,
    teamId: REGIONS[region].teamId,
    teamName: REGIONS[region].teamName,
    fromHolder: outgoing.holder,
    toHolder,
    fromCredential: outgoing.credential,
    toCredential: `CRED-${actor.phoneId}-${REGIONS[region].name}-${toHolder}`,
    status: '已受理',
    createdAt: at,
    acceptedAt: at,
    note: input.note?.trim() || `值守手机 ${actor.phoneId} 办理${REGIONS[region].name}警戒负责人转移：${outgoing.holder} → ${toHolder}。`,
    legacyDispositions: [],
  }
  state.orders.push(order)
  appendEvent(state, 'TAKEOVER_CREATE', `发起${REGIONS[region].name}警戒接管单 ${orderNo}：${outgoing.holder} 交班给 ${toHolder}（手机 ${actor.phoneId}）。`, actor.operator, at)
  return ok(`警戒接管单 ${orderNo} 已受理，等待区域确认后签发接管授权回执。`, order)
}

export function confirmTakeoverOrder(
  state: GuardTakeoverState,
  orderNo: string,
  confirmer?: string,
  clock: Clock = defaultClock,
): GuardResult<AuthReceipt> {
  const order = state.orders.find((item) => item.orderNo === orderNo)
  if (!order) return fail('NOT_FOUND', `没有找到警戒接管单 ${orderNo}`)
  if (order.status === '已完成' && order.receiptNo) {
    const existing = state.authReceipts.find((item) => item.receiptNo === order.receiptNo)
    return fail('CONFLICT', `警戒接管单 ${orderNo} 已完成区域确认并签发接管授权回执 ${order.receiptNo}，回执不可重复签发。`, existing)
  }
  const at = clock()
  const confirmerName = confirmer?.trim() || '区域管控值班员'

  // 区域确认：旧授权移交，新授权生效，记录接管时间。
  for (const grant of state.grants) {
    if (grant.region === order.region && grant.status === '有效') {
      grant.status = '已移交'
      grant.handedOverAt = at
      grant.orderNo = order.orderNo
      grant.receiptNo = order.receiptNo ?? undefined
    }
  }
  state.seq += 1
  const newGrant: RegionGrant = {
    grantNo: `QUAN-${order.phoneId}-${order.regionName}-${order.toHolder}-${state.seq}`,
    phoneId: order.phoneId,
    region: order.region,
    regionName: order.regionName,
    teamId: order.teamId,
    teamName: order.teamName,
    holder: order.toHolder,
    status: '有效',
    credential: order.toCredential,
    grantedAt: at,
    orderNo: order.orderNo,
  }
  state.grants.push(newGrant)

  const receiptNo = nextAuthReceiptNo(state, at)
  const receipt: AuthReceipt = {
    receiptNo,
    kind: '接管授权回执',
    orderNo: order.orderNo,
    phoneId: order.phoneId,
    region: order.region,
    regionName: order.regionName,
    teamId: order.teamId,
    teamName: order.teamName,
    fromHolder: order.fromHolder,
    toHolder: order.toHolder,
    credential: order.toCredential,
    signedAt: at,
    signer: confirmerName,
    status: '已签发',
    immutable: true,
    summary:
      `区域确认通过：${at} 起值守手机 ${order.phoneId} ${order.regionName}（${order.teamName}）警戒负责人由 ${order.fromHolder} 转移为 ${order.toHolder}，` +
      `授予区域凭据 ${order.toCredential}；接管范围仅限${order.regionName}，其他区域授权不随本单转移。`,
  }
  state.authReceipts.push(receipt)

  order.status = '已完成'
  order.confirmedAt = at
  order.takeoverAt = at
  order.issuedAt = at
  order.receiptNo = receiptNo
  // 回填旧授权上的回执号（上面循环时回执号尚未生成）。
  for (const grant of state.grants) {
    if (grant.region === order.region && grant.status === '已移交' && grant.orderNo === order.orderNo) {
      grant.receiptNo = receiptNo
    }
  }

  addWriteback(
    state,
    at,
    order.teamId,
    order.regionName,
    order.toHolder,
    `区域确认的授权结果回写班组换岗清单：${order.teamName}当前负责人更新为 ${order.toHolder}，关联接管单 ${order.orderNo} 与接管授权回执 ${receiptNo}。`,
    { orderNo: order.orderNo, receiptNo },
  )
  appendEvent(
    state,
    'REGION_CONFIRM',
    `区域确认完成，签发接管授权回执 ${receiptNo}：${order.toHolder} 接管${order.regionName}，接管时间 ${at}；授权结果已回写班组换岗清单。`,
    confirmerName,
    at,
  )
  return ok(`区域确认通过：接管授权回执 ${receiptNo} 已签发，${order.toHolder} 自 ${at} 起接管${order.regionName}。`, receipt)
}

/* ------------------------------------------------------------------ */
/* 班组换岗清单：受理 / 签发 / 迟到结果 / 旧单处置 / B49 恢复           */
/* ------------------------------------------------------------------ */

export interface AcceptHandoverInput {
  region: RegionCode
  title?: string
  acceptNo?: string
}

export function acceptHandover(
  state: GuardTakeoverState,
  input: AcceptHandoverInput,
  ctx?: ActorContext,
  clock: Clock = defaultClock,
): GuardResult<ShiftHandover> {
  const actor = resolveActor(state, ctx)
  const auth = authorizeRegionWrite(state, input.region, actor)
  if (!auth.ok || !auth.data) return fail(auth.code, auth.message)

  const regionInfo = REGIONS[input.region]
  const acceptNo = input.acceptNo?.trim() || nextAcceptNo(state, input.region)
  if (findHandover(state, acceptNo)) {
    return fail('CONFLICT', `受理号 ${acceptNo} 已存在，不能重复受理。`)
  }
  const at = clock()
  state.seq += 1
  const record: ShiftHandover = {
    id: state.seq,
    acceptNo,
    region: input.region,
    regionName: regionInfo.name,
    teamId: regionInfo.teamId,
    teamName: regionInfo.teamName,
    title: input.title?.trim() || `${regionInfo.name}班组换岗新办（${actor.operator} 受理）`,
    acceptor: actor.operator,
    acceptedAt: at,
    status: '已受理',
    phoneId: actor.phoneId,
    history: [
      { at, action: '受理换岗', by: actor.operator, detail: `受理号 ${acceptNo}；核对${regionInfo.name}本区授权 ${auth.data.credential}` },
    ],
  } satisfies ShiftHandover
  state.handovers.push(record)
  appendEvent(state, 'ACCEPT', `${regionInfo.name}新换岗 ${acceptNo} 已受理，受理人 ${actor.operator}。`, actor.operator, at)
  return ok(`已受理${regionInfo.name}换岗 ${acceptNo}（受理人 ${actor.operator}），可继续签发换岗回执。`, record)
}

interface IssueOptions {
  path?: IssuePath
  reverifyOf?: string
  receiptNo?: string
}

/** 签发换岗回执的统一闸门：授权 + 状态 + 审计快照。 */
export function issueShiftReceipt(
  state: GuardTakeoverState,
  acceptNo: string,
  ctx?: ActorContext,
  options: IssueOptions = {},
  clock: Clock = defaultClock,
): GuardResult<ShiftReceipt> {
  const actor = resolveActor(state, ctx)
  const record = findHandover(state, acceptNo)
  if (!record) return fail('NOT_FOUND', `没有找到受理号为 ${acceptNo} 的班组换岗记录。`)
  if (record.status === '已签发' && record.receiptNo) {
    const existing = state.shiftReceipts.find((item) => item.receiptNo === record.receiptNo)
    return fail(
      'CONFLICT',
      `受理号 ${acceptNo} 的换岗回执 ${record.receiptNo} 已由 ${record.signer} 于 ${record.signedAt} 签出，回执只能查看、不能重复签发或修改。`,
      existing,
    )
  }
  const auth = authorizeRegionWrite(state, record.region, actor)
  if (!auth.ok || !auth.data) return fail(auth.code, auth.message)

  const at = clock()
  const path: IssuePath = options.path ?? 'normal'
  const suffix = state.shiftReceipts.filter((item) => item.acceptNo === record.acceptNo).length + 1
  const receiptNo = options.receiptNo?.trim() || `HG-${record.acceptNo}-${String(suffix).padStart(2, '0')}`
  if (state.shiftReceipts.some((item) => item.receiptNo === receiptNo)) {
    return fail('CONFLICT', `换岗回执号 ${receiptNo} 已存在。`)
  }

  const receipt: ShiftReceipt = {
    receiptNo,
    kind: '换岗回执',
    acceptNo: record.acceptNo,
    region: record.region,
    regionName: record.regionName,
    teamId: record.teamId,
    teamName: record.teamName,
    acceptor: record.acceptor,
    signer: actor.operator,
    signedAt: at,
    signerRegion: record.regionName,
    phoneId: actor.phoneId,
    path,
    reverifyOf: options.reverifyOf,
    status: '已签发',
    immutable: true,
  }
  state.shiftReceipts.push(receipt)

  record.status = '已签发'
  record.signer = actor.operator
  record.signedAt = at
  record.signerRegion = record.regionName
  record.receiptNo = receiptNo
  record.path = path
  if (options.reverifyOf) record.originAcceptNo = options.reverifyOf
  pushHistory(
    record,
    at,
    `签发换岗回执 ${receiptNo}`,
    actor.operator,
    `实际签出人 ${actor.operator}，签出时区域快照：${record.regionName}${path === 'original-continue' ? '；凭原受理号继续签发' : path === 'reverify' ? `；来源原受理 ${options.reverifyOf}` : ''}`,
  )
  addWriteback(
    state,
    at,
    record.teamId,
    record.regionName,
    actor.operator,
    `${record.regionName}班组换岗 ${record.acceptNo} 已签出回执 ${receiptNo}，签出时负责人/区域：${actor.operator}/${record.regionName}。`,
    { receiptNo, acceptNo: record.acceptNo },
  )
  appendEvent(
    state,
    'SHIFT_SIGN',
    `${record.regionName} ${record.acceptNo} 换岗回执 ${receiptNo} 签发：实际签出人 ${actor.operator}（签出时区域 ${record.regionName}）。`,
    actor.operator,
    at,
  )
  return ok(`签发成功：${acceptNo} 换岗回执 ${receiptNo} 已签出，实际签出人 ${actor.operator}，区域 ${record.regionName}（快照已留存）。`, receipt)
}

/** B49 路径一：乙在重开的手机上凭原受理号 B49 接着完成签发。 */
export function continueOriginalIssue(
  state: GuardTakeoverState,
  acceptNo: string,
  ctx?: ActorContext,
  clock: Clock = defaultClock,
): GuardResult<ShiftReceipt> {
  const record = findHandover(state, acceptNo)
  if (!record) return fail('NOT_FOUND', `没有找到原受理号 ${acceptNo}`)
  if (record.acceptor !== '甲' && record.path === undefined) {
    // 仍然允许按原受理号续办，只是不标注特殊路径。
  }
  const result = issueShiftReceipt(state, acceptNo, ctx, { path: 'original-continue' }, clock)
  if (result.ok) {
    appendEvent(
      state,
      'ORIGINAL_CONTINUE',
      `手机重开后凭原受理号 ${acceptNo} 继续完成签发，原受理人 ${record.acceptor} 保留，实际签出人按当前授权记录为 ${resolveActor(state, ctx).operator}。`,
      resolveActor(state, ctx).operator,
    )
  }
  return result
}

/** B49 路径二：从原受理恢复到乙名下的重验，并完成重验签发。 */
export function reverifyFromOriginal(
  state: GuardTakeoverState,
  acceptNo: string,
  ctx?: ActorContext,
  clock: Clock = defaultClock,
): GuardResult<ShiftReceipt> {
  const actor = resolveActor(state, ctx)
  const origin = findHandover(state, acceptNo)
  if (!origin) return fail('NOT_FOUND', `没有找到原受理号 ${acceptNo}，无法恢复重验。`)
  const auth = authorizeRegionWrite(state, origin.region, actor)
  if (!auth.ok || !auth.data) return fail(auth.code, auth.message)

  const rvCount = state.handovers.filter((item) => item.originAcceptNo === acceptNo).length + 1
  const rvNo = `${acceptNo}-RV${rvCount}`
  if (findHandover(state, rvNo)) return fail('CONFLICT', `重验受理号 ${rvNo} 已存在。`)
  const at = clock()
  state.seq += 1
  const reverify: ShiftHandover = {
    id: state.seq,
    acceptNo: rvNo,
    region: origin.region,
    regionName: origin.regionName,
    teamId: origin.teamId,
    teamName: origin.teamName,
    title: `${origin.acceptNo} 原受理恢复重验（${actor.operator} 名下）`,
    acceptor: actor.operator,
    acceptedAt: at,
    status: '重验中',
    originAcceptNo: acceptNo,
    assignee: actor.operator,
    note: `从甲受理的原单 ${acceptNo} 恢复，重验责任归 ${actor.operator}。`,
    history: [
      { at, action: '从原受理恢复重验', by: actor.operator, detail: `来源受理号 ${acceptNo}（原受理人 ${origin.acceptor}），恢复到 ${actor.operator} 名下` },
    ],
  }
  state.handovers.push(reverify)
  appendEvent(state, 'REVERIFY_START', `原受理 ${acceptNo} 恢复到 ${actor.operator} 名下重验，重验号 ${rvNo}。`, actor.operator, at)

  const issued = issueShiftReceipt(state, rvNo, ctx, { path: 'reverify', reverifyOf: acceptNo }, clock)
  if (!issued.ok || !issued.data) return issued

  // 回写原单 B49 的审计快照，使「查 B49 实际签出人」可直接得到乙。
  origin.status = '重验完成'
  origin.signer = actor.operator
  origin.signedAt = issued.data.signedAt
  origin.signerRegion = origin.regionName
  origin.receiptNo = issued.data.receiptNo
  origin.path = 'reverify'
  origin.assignee = actor.operator
  pushHistory(origin, issued.data.signedAt, `恢复重验完成，回执 ${issued.data.receiptNo}`, actor.operator, `重验号 ${rvNo}；B49 实际签出人 ${actor.operator}`)
  appendEvent(
    state,
    'REVERIFY_DONE',
    `B49 已从原受理恢复到 ${actor.operator} 名下完成重验，回执 ${issued.data.receiptNo}；B49 实际签出人=${actor.operator}。`,
    actor.operator,
    issued.data.signedAt,
  )
  return ok(
    `已从原受理 ${acceptNo} 恢复到 ${actor.operator} 名下重验并签发回执 ${issued.data.receiptNo}；B49 实际签出人记录为 ${actor.operator}。`,
    issued.data,
  )
}

/** 模拟乙接管后，甲的旧交接结果迟到到达（B48）。 */
export function deliverLateResult(
  state: GuardTakeoverState,
  acceptNo: string,
  clock: Clock = defaultClock,
): GuardResult<ShiftHandover> {
  const record = findHandover(state, acceptNo)
  if (!record) return fail('NOT_FOUND', `没有找到受理号 ${acceptNo}`)
  if (record.lateResultArrivedAt) {
    return ok(`受理号 ${acceptNo} 的迟到交接结果已送达（${record.lateResultArrivedAt}），无需重复投递。`, record)
  }
  const at = clock()
  record.lateResultArrivedAt = at
  record.lateResult = `迟到的旧交接结果：原受理链路返回「受理成功」，签发回执确认延迟到达（原受理人 ${record.acceptor}）。`
  pushHistory(record, at, '旧交接结果迟到到达', '系统', record.lateResult)
  appendEvent(state, 'LATE_RESULT', `${record.regionName} ${acceptNo}（甲的旧交接）结果在乙接管后才迟到到达：受理成功。`, '系统', at)
  return ok(`${acceptNo} 的迟到旧交接结果已登记：受理成功。可依据接管授权回执决定继续履行余下步骤或转交给乙。`, record)
}

export type LegacyDecision = 'continue' | 'transfer'

/** 值守员依据接管授权回执，对已受理旧换岗做处置裁决。 */
export function disposeLegacyHandover(
  state: GuardTakeoverState,
  acceptNo: string,
  decision: LegacyDecision,
  ctx?: ActorContext,
  clock: Clock = defaultClock,
): GuardResult<ShiftHandover> {
  const actor = resolveActor(state, ctx)
  const record = findHandover(state, acceptNo)
  if (!record) return fail('NOT_FOUND', `没有找到受理号 ${acceptNo}`)
  const auth = authorizeRegionWrite(state, record.region, actor)
  if (!auth.ok || !auth.data) return fail(auth.code, auth.message)
  const order = latestCompletedOrder(state, record.region)
  const receiptNo = order?.receiptNo ?? '—'
  const at = clock()

  if (decision === 'continue') {
    record.disposition = 'continue'
    record.dispositionLabel = '可以履行余下步骤'
    record.disposedBy = actor.operator
    record.disposedAt = at
    if (record.status === '已转交') record.status = '已受理'
    pushHistory(record, at, '依据接管授权回执裁决：继续履行余下步骤', actor.operator, `授权回执 ${receiptNo}；原受理号保留，余下签发由当前有效授权人 ${actor.operator} 办理`)
    if (order) {
      order.legacyDispositions.push({ acceptNo, decision: 'continue', decisionLabel: '可以履行余下步骤', by: actor.operator, at, receiptNo })
    }
    appendEvent(state, 'LEGACY_DISPOSE', `接管授权回执 ${receiptNo} 查明：${record.regionName} 已受理旧换岗 ${acceptNo} 可以履行余下步骤（裁决人 ${actor.operator}）。`, actor.operator, at)
    return ok(`已依据接管授权回执 ${receiptNo} 查明：${acceptNo} 可以履行余下步骤；保留原受理号，剩余签发由${record.regionName}当前授权人 ${actor.operator} 完成。`, record)
  }

  record.disposition = 'transfer'
  record.dispositionLabel = '转交给乙'
  record.disposedBy = actor.operator
  record.disposedAt = at
  record.status = '已转交'
  record.assignee = actor.operator
  pushHistory(record, at, `旧换岗转交给${actor.operator}`, actor.operator, `依据接管授权回执 ${receiptNo}；此后${record.regionName}其余新办均由 ${actor.operator} 执行`)
  if (order) {
    order.legacyDispositions.push({ acceptNo, decision: 'transfer', decisionLabel: '转交给乙', by: actor.operator, at, receiptNo })
  }
  appendEvent(state, 'LEGACY_TRANSFER', `${record.regionName} 旧换岗 ${acceptNo} 已转交给${actor.operator}；随后${record.regionName}其余新办都由${actor.operator}执行。`, actor.operator, at)
  return ok(`已将 ${acceptNo} 转交给${actor.operator}承办；接管授权回执 ${receiptNo} 已记录该处置，${record.regionName}后续新办由${actor.operator}执行。`, record)
}

/* ------------------------------------------------------------------ */
/* 查询 / 审计                                                         */
/* ------------------------------------------------------------------ */

export interface ShiftReceiptFilter {
  region?: RegionCode | 'ALL'
  keyword?: string
}

export function listShiftReceipts(state: GuardTakeoverState, filter: ShiftReceiptFilter = {}): ShiftReceipt[] {
  return state.shiftReceipts
    .filter((item) => (filter.region && filter.region !== 'ALL' ? item.region === filter.region : true))
    .filter((item) => {
      const keyword = filter.keyword?.trim()
      if (!keyword) return true
      return [item.receiptNo, item.acceptNo, item.signer, item.regionName, item.teamName].some((field) =>
        String(field ?? '').includes(keyword),
      )
    })
    .sort((a, b) => b.signedAt.localeCompare(a.signedAt))
}

export function listHandovers(
  state: GuardTakeoverState,
  filter: { region?: RegionCode | 'ALL'; keyword?: string } = {},
): ShiftHandover[] {
  return state.handovers
    .filter((item) => (filter.region && filter.region !== 'ALL' ? item.region === filter.region : true))
    .filter((item) => {
      const keyword = filter.keyword?.trim()
      if (!keyword) return true
      return [item.acceptNo, item.title, item.acceptor, item.signer ?? '', item.teamName].some((field) =>
        String(field ?? '').includes(keyword),
      )
    })
    .sort((a, b) => String(b.acceptedAt).localeCompare(String(a.acceptedAt)))
}

/** B49 审计：实际签出人 + 乙的接管时间，以及所属区域 / 回执 / 接管单。 */
export function auditAcceptNo(state: GuardTakeoverState, acceptNo: string): AcceptAudit | null {
  const key = String(acceptNo ?? '').trim()
  const record = findHandover(state, key)
  if (!record) {
    // 允许直接查重验号（B49-RV1）。
    const rv = state.handovers.find((item) => item.acceptNo === key || item.originAcceptNo === key)
    if (!rv) return null
    return auditFromRecord(state, rv)
  }
  return auditFromRecord(state, record)
}

function auditFromRecord(state: GuardTakeoverState, record: ShiftHandover): AcceptAudit {
  const order = latestCompletedOrder(state, record.region)
  const active = state.grants
    .filter((grant) => grant.region === record.region && grant.status === '有效')
    .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0]
  const directReceipt = record.receiptNo
    ? state.shiftReceipts.find((item) => item.receiptNo === record.receiptNo)
    : undefined
  const linkedReverify = state.shiftReceipts.find(
    (item) => item.acceptNo === record.acceptNo || item.reverifyOf === record.acceptNo,
  )
  const receipt = directReceipt ?? linkedReverify
  const issued = record.status === '已签发' || record.status === '重验完成' || Boolean(receipt)

  return {
    acceptNo: record.acceptNo,
    regionName: record.regionName,
    teamName: record.teamName,
    acceptor: record.acceptor,
    status: record.status,
    actualSigner: record.signer ?? receipt?.signer ?? null,
    signedAt: record.signedAt ?? receipt?.signedAt ?? null,
    signerRegion: record.signerRegion ?? receipt?.signerRegion ?? record.regionName,
    receiptNo: record.receiptNo ?? receipt?.receiptNo ?? null,
    path: record.path ?? receipt?.path ?? null,
    takeoverAt: order?.takeoverAt ?? active?.grantedAt ?? null,
    newHolder: order?.toHolder ?? active?.holder ?? null,
    orderNo: order?.orderNo ?? null,
    authReceiptNo: order?.receiptNo ?? active?.receiptNo ?? null,
    resolution: issued ? (record.path === 'reverify' || receipt?.path === 'reverify' ? 'reverify' : 'issued') : 'pending',
  }
}

/** 分别查北区 / 未换人的南区历史回执。 */
export function queryRegionHistory(state: GuardTakeoverState, region: RegionCode): {
  region: RegionInfo
  receipts: ShiftReceipt[]
  handovers: ShiftHandover[]
  takeover: TakeoverOrder | undefined
  activeGrant: RegionGrant | undefined
} {
  return {
    region: REGIONS[region],
    receipts: listShiftReceipts(state, { region }),
    handovers: listHandovers(state, { region }),
    takeover: latestCompletedOrder(state, region),
    activeGrant: state.grants.filter((g) => g.region === region && g.status === '有效').sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0],
  }
}
