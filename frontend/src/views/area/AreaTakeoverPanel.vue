<template>
  <div v-if="state" class="tc-console" data-testid="guard-takeover-console" data-module="guard-takeover">
    <!-- 场景说明 -->
    <section class="tc-intro" data-testid="tc-intro">
      <h3>警戒接管与接管授权回执</h3>
      <p>
        区域管控补齐<strong>警戒接管单</strong>与<strong>接管授权回执</strong>：同一台值守手机
        <code data-testid="phone-id-intro">N12</code> 换发本区责任人时，按警戒区核对当前班组与区域凭据；
        交接后新事项按区域归属办理，已交出的旧回执只可查看，跨区越权一律拒绝。
      </p>
      <div class="tc-matrix" data-testid="authority-matrix">
        <span class="tc-matrix-item" :class="matrixClass('NORTH')">
          北区：当前有效授权 → {{ matrixHolder('NORTH') }}（{{ matrixGrant('NORTH')?.credential ?? '无' }}）
        </span>
        <span class="tc-matrix-item" :class="matrixClass('SOUTH')">
          南区：当前有效授权 → {{ matrixHolder('SOUTH') }}（{{ matrixGrant('SOUTH')?.credential ?? '无' }}）
        </span>
      </div>
    </section>

    <!-- 值守手机 / 当前身份 -->
    <section class="tc-block" data-testid="phone-bar">
      <div class="tc-block-head">
        <h4>值守手机与当前页面身份</h4>
        <div class="tc-toolbar">
          <button class="btn" type="button" data-testid="reopen-phone" @click="onReopenPhone">重开值守手机</button>
          <button class="btn ghost" type="button" data-testid="reset-before" @click="onReset('before')">重置：接管前时序</button>
          <button class="btn ghost" type="button" data-testid="reset-scenario" @click="onReset('after')">重置：题述接管后基线</button>
        </div>
      </div>
      <div class="tc-session-row">
        <div class="tc-phone">
          <span class="tc-label">值守手机编号</span>
          <strong data-testid="phone-id">N12</strong>
        </div>
        <div class="tc-session">
          <span class="tc-label">当前页面值守人（模拟旧页面 / 重开后的手机身份）</span>
          <div class="tc-segmented" role="group" aria-label="切换当前值守人">
            <button
              type="button"
              class="tc-seg"
              :class="{ active: currentOperator === '甲' }"
              data-testid="switch-session-jia"
              @click="onSwitchSession('甲')"
            >甲（原北区 / 南区负责人）</button>
            <button
              type="button"
              class="tc-seg"
              :class="{ active: currentOperator === '乙' }"
              data-testid="switch-session-yi"
              @click="onSwitchSession('乙')"
            >乙（北区接任负责人）</button>
          </div>
        </div>
        <div class="tc-current">
          <span class="tc-label">当前身份</span>
          <strong data-testid="session-operator">{{ state.session.phoneId }} · {{ currentOperator }}</strong>
        </div>
      </div>
      <div
        v-if="banner"
        class="tc-banner"
        :class="banner.ok ? 'ok' : 'err'"
        :data-testid="banner.ok ? 'takeover-success' : 'takeover-error'"
        :data-kind="banner.ok ? 'ok' : 'error'"
        role="alert"
      >{{ banner.text }}</div>
    </section>

    <!-- 区域授权状态 -->
    <section class="tc-block">
      <div class="tc-block-head"><h4>区域授权 / 区域凭据状态</h4></div>
      <div class="table-scroll">
        <table class="data-table" data-testid="grant-table">
          <thead>
            <tr>
              <th>警戒区</th><th>警戒班组</th><th>负责人</th><th>区域凭据</th><th>状态</th>
              <th>生效 / 接管时间</th><th>警戒接管单</th><th>接管授权回执</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="grant in state.grants" :key="grant.grantNo" :data-testid="`grant-row-${grant.holder}-${grant.regionName}`" :data-status="grant.status">
              <td data-testid="grant-region">{{ grant.regionName }}</td>
              <td>{{ grant.teamName }}</td>
              <td>{{ grant.holder }}</td>
              <td class="tc-mono">{{ grant.credential }}</td>
              <td>
                <span class="tc-badge" :class="grant.status === '有效' ? 'tc-badge-ok' : 'tc-badge-muted'">{{ grant.status }}</span>
              </td>
              <td>{{ grant.grantedAt }}</td>
              <td>{{ grant.orderNo ?? '—' }}</td>
              <td>{{ grant.receiptNo ?? '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 警戒接管单 + 发起表单 -->
    <section class="tc-block" data-testid="order-section">
      <div class="tc-block-head">
        <h4>警戒接管单（记录手机交班时警戒负责人转移）</h4>
      </div>
      <form class="tc-form" data-testid="order-form" @submit.prevent="onCreateOrder">
        <label class="tc-field">
          <span>接管警戒区</span>
          <select v-model="orderForm.region" data-testid="order-region">
            <option value="NORTH">北区（北区班组）</option>
            <option value="SOUTH">南区（南区班组）</option>
          </select>
        </label>
        <label class="tc-field">
          <span>接管人</span>
          <select v-model="orderForm.toHolder" data-testid="order-to-holder">
            <option value="乙">乙</option>
            <option value="甲">甲</option>
          </select>
        </label>
        <label class="tc-field tc-field-grow">
          <span>交接说明（可选）</span>
          <input v-model="orderForm.note" data-testid="order-note" placeholder="例如：N12 换发北区责任人，南区权限不转移" />
        </label>
        <button class="btn primary" type="submit" data-testid="create-order-submit">发起警戒接管单</button>
      </form>
      <div class="table-scroll">
        <table class="data-table" data-testid="order-list">
          <thead>
            <tr>
              <th>接管单号</th><th>手机</th><th>区域</th><th>交班 → 接班</th><th>状态</th>
              <th>接管时间</th><th>接管授权回执</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in state.orders" :key="order.orderNo" :data-testid="`order-row-${order.orderNo}`">
              <td class="tc-mono">{{ order.orderNo }}</td>
              <td>{{ order.phoneId }}</td>
              <td>{{ order.regionName }}</td>
              <td>{{ order.fromHolder }} → {{ order.toHolder }}</td>
              <td><span class="tc-badge" :class="order.status === '已完成' ? 'tc-badge-ok' : 'tc-badge-warn'">{{ order.status }}</span></td>
              <td>{{ order.takeoverAt ?? '—' }}</td>
              <td class="tc-mono">{{ order.receiptNo ?? '—' }}</td>
              <td class="row-actions">
                <button
                  v-if="order.status !== '已完成'"
                  class="link"
                  type="button"
                  :data-testid="`confirm-order-${order.orderNo}`"
                  @click="onConfirmOrder(order.orderNo)"
                >区域确认并签发接管授权回执</button>
                <button
                  v-else
                  class="link"
                  type="button"
                  :data-testid="`view-auth-receipt-${order.receiptNo}`"
                  @click="showAuthReceipt(order.receiptNo)"
                >查看接管授权回执</button>
              </td>
            </tr>
            <tr v-if="!state.orders.length">
              <td colspan="8" class="empty-state">暂无警戒接管单，可在上方发起。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 接管授权回执 -->
    <section class="tc-block">
      <div class="tc-block-head"><h4>接管授权回执（出动班组换岗授权凭据，签发后只读）</h4></div>
      <div class="table-scroll">
        <table class="data-table" data-testid="auth-receipt-list">
          <thead>
            <tr><th>回执号</th><th>接管单</th><th>手机</th><th>区域</th><th>交班 → 接班</th><th>授予凭据</th><th>签发时间</th><th>签发方</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="receipt in authReceipts" :key="receipt.receiptNo" :data-testid="`auth-receipt-row-${receipt.receiptNo}`">
              <td class="tc-mono">{{ receipt.receiptNo }}</td>
              <td class="tc-mono">{{ receipt.orderNo }}</td>
              <td>{{ receipt.phoneId }}</td>
              <td>{{ receipt.regionName }}</td>
              <td>{{ receipt.fromHolder }} → {{ receipt.toHolder }}</td>
              <td class="tc-mono">{{ receipt.credential }}</td>
              <td>{{ receipt.signedAt }}</td>
              <td>{{ receipt.signer }}</td>
              <td class="row-actions">
                <button class="link" type="button" :data-testid="`view-auth-receipt-detail-${receipt.receiptNo}`" @click="showAuthReceipt(receipt.receiptNo)">查看回执</button>
              </td>
            </tr>
            <tr v-if="!authReceipts.length"><td colspan="9" class="empty-state">接管单经区域确认后在此生成接管授权回执。</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 班组换岗清单 -->
    <section class="tc-block" data-testid="shift-section">
      <div class="tc-block-head">
        <h4>班组换岗清单（受理号 → 换岗回执）</h4>
        <div class="tc-filter-tabs" role="group" aria-label="按区域筛选换岗清单">
          <button type="button" class="tc-seg" :class="{ active: shiftFilter === 'ALL' }" data-testid="shift-filter-ALL" @click="shiftFilter = 'ALL'">全部</button>
          <button type="button" class="tc-seg" :class="{ active: shiftFilter === 'NORTH' }" data-testid="shift-filter-NORTH" @click="shiftFilter = 'NORTH'">北区</button>
          <button type="button" class="tc-seg" :class="{ active: shiftFilter === 'SOUTH' }" data-testid="shift-filter-SOUTH" @click="shiftFilter = 'SOUTH'">南区</button>
        </div>
      </div>

      <form class="tc-form" data-testid="shift-form" @submit.prevent="onAcceptShift">
        <label class="tc-field">
          <span>新办归属区域（按区域归属决定，核对当前身份授权）</span>
          <select v-model="shiftForm.region" data-testid="new-shift-region">
            <option value="NORTH">北区</option>
            <option value="SOUTH">南区</option>
          </select>
        </label>
        <label class="tc-field tc-field-grow">
          <span>事项说明（可选）</span>
          <input v-model="shiftForm.title" data-testid="new-shift-title" placeholder="例如：北区警戒换岗新办" />
        </label>
        <button class="btn primary" type="submit" data-testid="accept-shift-submit">受理新换岗</button>
      </form>

      <div class="table-scroll">
        <table class="data-table" data-testid="shift-list">
          <thead>
            <tr>
              <th>受理号</th><th>区域</th><th>班组</th><th>事项</th><th>受理人</th><th>受理时间</th>
              <th>状态</th><th>当前承办 / 处置</th><th>实际签出人</th><th>签出时间</th><th>换岗回执</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visibleHandovers" :key="row.id" :data-testid="`handover-row-${row.acceptNo}`" :data-status="row.status">
              <td class="tc-mono"><strong>{{ row.acceptNo }}</strong></td>
              <td>{{ row.regionName }}</td>
              <td>{{ row.teamName }}</td>
              <td class="tc-title-cell">{{ row.title }}</td>
              <td>{{ row.acceptor }}</td>
              <td class="tc-mono">{{ row.acceptedAt }}</td>
              <td><span class="tc-badge" :class="handoverBadgeClass(row.status)">{{ row.status }}</span></td>
              <td>
                <span v-if="row.assignee">承办 {{ row.assignee }}</span>
                <span v-else-if="row.dispositionLabel">{{ row.dispositionLabel }}</span>
                <span v-else>—</span>
              </td>
              <td data-testid="signer-cell">{{ row.signer ?? '未签发' }}</td>
              <td class="tc-mono">{{ row.signedAt ?? '—' }}</td>
              <td class="tc-mono">{{ row.receiptNo ?? '—' }}</td>
              <td class="row-actions tc-actions-cell">
                <!-- B48：迟到结果 + 旧单处置 -->
                <template v-if="row.acceptNo === 'B48'">
                  <button v-if="!row.lateResultArrivedAt" class="link" type="button" data-testid="late-B48" @click="onDeliverLate('B48')">送达迟到结果</button>
                  <button class="link" type="button" data-testid="dispose-continue-B48" @click="onDispose('B48', 'continue')">继续履行余下步骤</button>
                  <button class="link" type="button" data-testid="dispose-transfer-B48" @click="onDispose('B48', 'transfer')">转交给乙</button>
                  <button v-if="row.status !== '已签发'" class="link" type="button" data-testid="sign-B48" @click="onSign(row.acceptNo)">签发换岗回执</button>
                  <button v-else class="link" type="button" data-testid="view-shift-receipt-B48" @click="showShiftReceipt(row)">查看回执</button>
                </template>
                <!-- B49：原受理号续签 / 恢复乙名下重验 -->
                <template v-else-if="row.acceptNo === 'B49'">
                  <button class="link" type="button" data-testid="continue-B49" @click="onContinueB49">凭原受理号 B49 继续签发</button>
                  <button class="link" type="button" data-testid="reverify-B49" @click="onReverifyB49">从原受理恢复到乙名下重验</button>
                  <button v-if="row.status === '已签发' || row.status === '重验完成'" class="link" type="button" data-testid="view-shift-receipt-B49" @click="showShiftReceipt(row)">查看 B49 回执</button>
                </template>
                <!-- 其余待办：统一签发闸门（甲旧页面签 B50 会被明确拒绝） -->
                <template v-else>
                  <button
                    v-if="row.status !== '已签发'"
                    class="link"
                    type="button"
                    :data-testid="`sign-${row.acceptNo}`"
                    @click="onSign(row.acceptNo)"
                  >签发换岗回执</button>
                  <button v-else class="link" type="button" :data-testid="`view-shift-receipt-${row.acceptNo}`" @click="showShiftReceipt(row)">查看回执</button>
                </template>
              </td>
            </tr>
            <tr v-if="!visibleHandovers.length">
              <td colspan="12" class="empty-state">该区域暂无换岗记录。</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="tc-hint">
        授权闸门对每次签发 / 受理实时核对：当前身份必须持有该记录所属警戒区的有效授权。
        例如切换到「甲」后签发北区 B50，或切换到「乙」后新签南区，都会收到明确的跨区越权拒绝。
      </p>
    </section>

    <!-- 换岗回执查询 / B49 审计 -->
    <section class="tc-block" data-testid="receipt-query">
      <div class="tc-block-head"><h4>已签出换岗回执查询（留存签出时负责人与区域）</h4></div>
      <div class="tc-filter-tabs">
        <button type="button" class="tc-seg" :class="{ active: receiptFilter === 'ALL' }" data-testid="query-receipts-ALL" @click="receiptFilter = 'ALL'">全部回执</button>
        <button type="button" class="tc-seg" :class="{ active: receiptFilter === 'NORTH' }" data-testid="query-receipts-NORTH" @click="receiptFilter = 'NORTH'">只查北区历史回执</button>
        <button type="button" class="tc-seg" :class="{ active: receiptFilter === 'SOUTH' }" data-testid="query-receipts-SOUTH" @click="receiptFilter = 'SOUTH'">只查南区历史回执</button>
      </div>
      <div class="table-scroll">
        <table class="data-table" data-testid="shift-receipt-table">
          <thead>
            <tr><th>换岗回执号</th><th>受理号</th><th>区域（签出快照）</th><th>签出时负责人 / 实际签出人</th><th>受理人</th><th>签出时间</th><th>办理路径</th></tr>
          </thead>
          <tbody>
            <tr v-for="receipt in visibleReceipts" :key="receipt.receiptNo" :data-testid="`shift-receipt-row-${receipt.receiptNo}`">
              <td class="tc-mono">{{ receipt.receiptNo }}</td>
              <td class="tc-mono">{{ receipt.acceptNo }}</td>
              <td data-testid="receipt-region">{{ receipt.signerRegion }}</td>
              <td data-testid="receipt-signer"><strong>{{ receipt.signer }}</strong></td>
              <td>{{ receipt.acceptor }}</td>
              <td class="tc-mono">{{ receipt.signedAt }}</td>
              <td>{{ pathLabel(receipt.path) }}</td>
            </tr>
            <tr v-if="!visibleReceipts.length"><td colspan="7" class="empty-state">没有符合条件的换岗回执。</td></tr>
          </tbody>
        </table>
      </div>

      <div class="tc-audit" data-testid="audit-panel">
        <h5>受理号签出审计（查 B49 实际签出人 / 乙的接管时间）</h5>
        <form class="tc-form" @submit.prevent="runAudit">
          <label class="tc-field">
            <span>受理号</span>
            <input v-model="auditNo" data-testid="audit-input" placeholder="例如 B49" />
          </label>
          <button class="btn primary" type="submit" data-testid="audit-query">查签出审计</button>
        </form>
        <div v-if="audit" class="tc-audit-card" data-testid="audit-result">
          <dl class="tc-audit-grid">
            <div><dt>受理号</dt><dd data-testid="audit-accept-no">{{ audit.acceptNo }}</dd></div>
            <div><dt>所属区域 / 班组</dt><dd data-testid="audit-region">{{ audit.regionName }} · {{ audit.teamName }}</dd></div>
            <div><dt>原始受理人</dt><dd>{{ audit.acceptor }}</dd></div>
            <div><dt>记录状态</dt><dd>{{ audit.status }}（{{ audit.resolution === 'pending' ? '回执尚未签发' : audit.resolution === 'reverify' ? '经乙名下重验签出' : '已签出' }}）</dd></div>
            <div><dt>实际签出人</dt><dd data-testid="audit-signer"><strong>{{ audit.actualSigner ?? '尚未签出' }}</strong></dd></div>
            <div><dt>签出时间</dt><dd class="tc-mono">{{ audit.signedAt ?? '—' }}</dd></div>
            <div><dt>签出时区域快照</dt><dd>{{ audit.signerRegion ?? '—' }}</dd></div>
            <div><dt>换岗回执号</dt><dd class="tc-mono">{{ audit.receiptNo ?? '—' }}</dd></div>
            <div><dt>乙的接管时间</dt><dd class="tc-mono" data-testid="audit-takeover-time">{{ audit.takeoverAt ?? '—' }}</dd></div>
            <div><dt>当前区域负责人</dt><dd>{{ audit.newHolder ?? '—' }}</dd></div>
            <div><dt>警戒接管单</dt><dd class="tc-mono">{{ audit.orderNo ?? '—' }}</dd></div>
            <div><dt>接管授权回执</dt><dd class="tc-mono">{{ audit.authReceiptNo ?? '—' }}</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <!-- 回写记录 + 事件时间线 -->
    <section class="tc-block tc-two-col">
      <div>
        <div class="tc-block-head">
          <h4>回写班组换岗清单记录</h4>
          <button class="btn" type="button" data-testid="sync-writeback" @click="onSyncWriteback">重新回写 team 清单</button>
        </div>
        <ul class="tc-writeback-list" data-testid="writeback-list">
          <li
            v-for="item in writebacks"
            :key="item.id"
            class="tc-wb-card"
            :data-testid="`writeback-row-${item.id}`"
          >
            <div class="tc-wb-head">
              <span class="tc-mono tc-wb-time">{{ item.at }}</span>
              <span class="tc-badge tc-badge-info">{{ item.targetModule }} 模块 · 班组换岗清单</span>
              <strong class="tc-wb-holder">负责人：{{ item.holder }}</strong>
            </div>
            <div class="tc-wb-meta">
              <span>{{ item.teamId }} / {{ item.regionName }}</span>
              <span v-if="item.orderNo">警戒接管单 {{ item.orderNo }}</span>
              <span v-if="item.receiptNo">接管授权回执 {{ item.receiptNo }}</span>
              <span v-if="item.acceptNo">受理号 {{ item.acceptNo }}</span>
            </div>
            <p class="tc-wb-summary">{{ item.summary }}</p>
          </li>
          <li v-if="!writebacks.length" class="empty-state">暂无回写记录。</li>
        </ul>
      </div>
      <div>
        <div class="tc-block-head"><h4>接管 / 换岗事件时间线</h4></div>
        <ol class="tc-timeline" data-testid="event-timeline">
          <li v-for="event in events" :key="event.id" :data-testid="`event-row-${event.id}`">
            <div class="tc-timeline-head">
              <span class="tc-timeline-time tc-mono">{{ event.at }}</span>
              <span class="tc-timeline-type">{{ eventTypeLabel(event.type) }}</span>
              <span v-if="event.actor" class="tc-timeline-actor">操作人：{{ event.actor }}</span>
            </div>
            <span class="tc-timeline-msg">{{ event.message }}</span>
          </li>
        </ol>
      </div>
    </section>

    <!-- 回执查看弹窗（只读） -->
    <div v-if="modal" class="modal-backdrop" data-testid="receipt-modal" @click.self="modal = null">
      <div class="modal tc-modal" role="dialog" aria-modal="true" :aria-label="modal.title">
        <h3>{{ modal.title }}</h3>
        <dl class="tc-modal-grid">
          <div v-for="field in modal.fields" :key="field.label"><dt>{{ field.label }}</dt><dd>{{ field.value }}</dd></div>
        </dl>
        <p class="tc-hint">回执为已签发凭证，只能查看，不能修改或删除；历史签出信息按签出时快照保存。</p>
        <div class="page-actions">
          <button class="btn primary" type="button" data-testid="close-receipt-modal" @click="modal = null">关闭</button>
        </div>
      </div>
    </div>
  </div>
  <div v-else class="page"><p class="empty-state">警戒接管数据加载中…</p></div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  auditAcceptNo,
  confirmTakeoverOrder,
  continueWithOriginalAcceptNo,
  createTakeoverOrder,
  disposeLegacyHandover,
  getTakeoverState,
  issueShiftReceipt,
  listAuthorizationReceipts,
  listEvents,
  listShiftHandover,
  listShiftReceipts,
  listWritebacks,
  acceptShiftHandover,
  deliverLateHandoverResult,
  reopenPhone,
  resetScenario,
  reverifyUnderCurrentHolder,
  switchSession,
  syncTeamShiftList,
} from '@/api/takeover-service'
import type {
  AcceptAudit,
  AuthReceipt,
  GuardResult,
  GuardTakeoverState,
  LegacyDecision,
  RegionCode,
  ScenarioPhase,
  ShiftHandover,
  ShiftReceipt,
} from '@/domain/guard-takeover'

const state = ref<GuardTakeoverState | null>(null)
const renderTick = ref(0)
const banner = ref<{ ok: boolean; text: string } | null>(null)
const shiftFilter = ref<RegionCode | 'ALL'>('ALL')
const receiptFilter = ref<RegionCode | 'ALL'>('ALL')
const auditNo = ref('B49')
const audit = ref<AcceptAudit | null>(null)
const modal = ref<{ title: string; fields: Array<{ label: string; value: string }> } | null>(null)

const orderForm = ref({ region: 'NORTH' as RegionCode, toHolder: '乙', note: '' })
const shiftForm = ref({ region: 'NORTH' as RegionCode, title: '' })

const currentOperator = computed(() => {
  void renderTick.value
  return state.value?.session.operator ?? ''
})
const authReceipts = computed<AuthReceipt[]>(() => {
  void renderTick.value
  return listAuthorizationReceipts()
})
const writebacks = computed(() => {
  void renderTick.value
  return listWritebacks()
})
const events = computed(() => {
  void renderTick.value
  return listEvents()
})
const visibleHandovers = computed<ShiftHandover[]>(() => {
  void renderTick.value
  return listShiftHandover({ region: shiftFilter.value })
})
const visibleReceipts = computed<ShiftReceipt[]>(() => {
  void renderTick.value
  return listShiftReceipts({ region: receiptFilter.value })
})

function refresh() {
  state.value = getTakeoverState()
  renderTick.value += 1
}

function report(result: GuardResult): GuardResult {
  banner.value = { ok: result.ok, text: result.message }
  refresh()
  return result
}

function matrixGrant(region: RegionCode) {
  return state.value?.grants
    .filter((grant) => grant.region === region && grant.status === '有效')
    .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))[0]
}

function matrixHolder(region: RegionCode): string {
  return matrixGrant(region)?.holder ?? '无有效授权'
}

function matrixClass(region: RegionCode): string {
  const grant = matrixGrant(region)
  if (!grant) return 'tc-matrix-deny'
  return grant.holder === currentOperator.value ? 'tc-matrix-mine' : 'tc-matrix-other'
}

function handoverBadgeClass(status: string): string {
  if (status === '已签发' || status === '重验完成') return 'tc-badge-ok'
  if (status === '已转交') return 'tc-badge-warn'
  if (status === '已撤回') return 'tc-badge-err'
  return 'tc-badge-info'
}

function pathLabel(path?: ShiftReceipt['path']): string {
  if (path === 'original-continue') return '凭原受理号继续签发'
  if (path === 'reverify') return '原受理恢复 · 乙名下重验'
  return '正常签发'
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  DUTY_START: '开班值守',
  ACCEPT: '受理',
  TAKEOVER_CREATE: '发起接管单',
  REGION_CONFIRM: '区域确认',
  WRITEBACK: '回写清单',
  SESSION: '切换身份',
  SHIFT_SIGN: '签发换岗回执',
  ORIGINAL_CONTINUE: '原受理续签',
  REVERIFY_START: '恢复重验',
  REVERIFY_DONE: '重验完成',
  LATE_RESULT: '迟到结果到达',
  LEGACY_DISPOSE: '旧单处置',
  LEGACY_TRANSFER: '旧单转交',
}

function eventTypeLabel(type: string): string {
  return EVENT_TYPE_LABELS[type] ?? type
}

function onSwitchSession(operator: string) {
  report(switchSession({ operator }))
}

function onReset(phase: ScenarioPhase) {
  resetScenario(phase)
  refresh()
  banner.value = {
    ok: true,
    text: phase === 'after'
      ? '已重置为题述「乙接管北区后」基线：N12 当前身份为乙，北区授权归乙、南区仍归甲，B48/B49/B50 保持甲受理未发回执。'
      : '已重置为「接管前时序」：甲同时持有北区、南区授权，可发起北区警戒接管单并走区域确认签发回执。',
  }
  audit.value = null
}

function onReopenPhone() {
  const result = reopenPhone()
  banner.value = { ok: result.ok, text: result.message }
  refresh()
}

function onSyncWriteback() {
  const rows = syncTeamShiftList()
  banner.value = { ok: true, text: `已把当前区域授权结果重新回写到 team 班组换岗清单（team 模块共 ${rows.length} 条班组记录，TEAM-NORTH/TEAM-SOUTH 按有效授权 upsert）。` }
  refresh()
}

function onCreateOrder() {
  report(
    createTakeoverOrder({
      region: orderForm.value.region,
      toHolder: orderForm.value.toHolder,
      note: orderForm.value.note,
    }),
  )
  orderForm.value.note = ''
}

function onConfirmOrder(orderNo: string) {
  report(confirmTakeoverOrder(orderNo, '区域管控值班员'))
}

function onAcceptShift() {
  report(
    acceptShiftHandover({
      region: shiftForm.value.region,
      title: shiftForm.value.title,
    }),
  )
  shiftForm.value.title = ''
}

function onSign(acceptNo: string) {
  report(issueShiftReceipt(acceptNo))
}

function onContinueB49() {
  report(continueWithOriginalAcceptNo('B49'))
  runAudit()
}

function onReverifyB49() {
  report(reverifyUnderCurrentHolder('B49'))
  runAudit()
}

function onDeliverLate(acceptNo: string) {
  report(deliverLateHandoverResult(acceptNo))
}

function onDispose(acceptNo: string, decision: LegacyDecision) {
  report(disposeLegacyHandover(acceptNo, decision))
}

function runAudit() {
  const result = auditAcceptNo(auditNo.value)
  audit.value = result
  if (!result) {
    banner.value = { ok: false, text: `没有找到受理号 ${auditNo.value} 的换岗记录。` }
  }
}

function showAuthReceipt(receiptNo: string | undefined) {
  if (!receiptNo) return
  const receipt = listAuthorizationReceipts().find((item) => item.receiptNo === receiptNo)
  if (!receipt) return
  modal.value = {
    title: `接管授权回执 ${receipt.receiptNo}`,
    fields: [
      { label: '单据类型', value: receipt.kind },
      { label: '关联警戒接管单', value: receipt.orderNo },
      { label: '值守手机', value: receipt.phoneId },
      { label: '警戒区域 / 班组', value: `${receipt.regionName} · ${receipt.teamName}` },
      { label: '负责人转移', value: `${receipt.fromHolder} → ${receipt.toHolder}` },
      { label: '授予区域凭据', value: receipt.credential },
      { label: '签发时间 / 接管时间', value: receipt.signedAt },
      { label: '签发方', value: receipt.signer },
      { label: '状态', value: `${receipt.status}（不可修改）` },
      { label: '回执摘要', value: receipt.summary },
    ],
  }
}

function showShiftReceipt(row: ShiftHandover) {
  const receipt = listShiftReceipts().find(
    (item) => item.receiptNo === row.receiptNo || (row.acceptNo === 'B49' && item.reverifyOf === 'B49'),
  ) ?? listShiftReceipts().find((item) => item.acceptNo === row.acceptNo)
  if (!receipt) {
    banner.value = { ok: false, text: `受理号 ${row.acceptNo} 尚未签出换岗回执。` }
    return
  }
  modal.value = {
    title: `换岗回执 ${receipt.receiptNo}`,
    fields: [
      { label: '受理号', value: receipt.acceptNo },
      { label: '单据类型', value: receipt.kind },
      { label: '警戒区域（签出快照）', value: receipt.signerRegion },
      { label: '警戒班组', value: receipt.teamName },
      { label: '原始受理人', value: receipt.acceptor },
      { label: '实际签出人（签出时负责人）', value: receipt.signer },
      { label: '签出时间', value: receipt.signedAt },
      { label: '值守手机', value: receipt.phoneId },
      { label: '办理路径', value: pathLabel(receipt.path) },
      { label: '状态', value: `${receipt.status}（只读快照，不可修改）` },
    ],
  }
}

onMounted(() => {
  refresh()
  runAudit()
})
</script>

<style scoped>
.tc-console { display: flex; flex-direction: column; gap: 16px; margin: 8px 0 28px; }
.tc-intro { background: #fff; border: 1px solid var(--border); border-left: 5px solid #175849; border-radius: 10px; padding: 14px 16px; }
.tc-intro h3 { margin: 0 0 6px; font-size: 18px; color: #163e32; }
.tc-intro p { margin: 0; font-size: 13px; line-height: 1.8; color: #344e40; }
.tc-intro code { background: #e6ede7; border-radius: 4px; padding: 1px 6px; font-family: 'IBM Plex Mono', monospace; font-weight: 700; }
.tc-matrix { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.tc-matrix-item { font-size: 12px; border-radius: 999px; padding: 4px 12px; border: 1px solid var(--border); background: #f6f8f6; }
.tc-matrix-mine { background: #dce9cc; border-color: #708c70; color: #163e32; font-weight: 700; }
.tc-matrix-other { background: #eef2f7; color: #344e40; }
.tc-matrix-deny { background: #fdecea; border-color: #e0a39c; color: #b42318; font-weight: 700; }
.tc-block { background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
.tc-block-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.tc-block-head h4 { margin: 0; font-size: 15px; color: #163e32; }
.tc-toolbar { display: flex; gap: 8px; flex-wrap: wrap; }
.tc-session-row { display: grid; grid-template-columns: 150px 1fr 220px; gap: 16px; align-items: end; }
.tc-label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 4px; }
.tc-phone strong { font: 700 22px/1.4 'IBM Plex Mono', monospace; color: #173c32; }
.tc-current strong { font-size: 15px; color: #173c32; }
.tc-segmented, .tc-filter-tabs { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.tc-seg { min-height: 36px; border: 1px solid #9eafa4; background: #fff; border-radius: 8px; padding: 6px 12px; font-size: 13px; cursor: pointer; color: #344e40; }
.tc-seg.active { background: #175849; border-color: #175849; color: #fff; font-weight: 700; }
.tc-banner { margin-top: 12px; border-radius: 8px; padding: 10px 14px; font-size: 13px; line-height: 1.7; border: 1px solid; }
.tc-banner.ok { background: #ecf6ee; border-color: #9cc7a4; color: #1d5c33; }
.tc-banner.err { background: #fdecea; border-color: #e0a39c; color: #b42318; font-weight: 600; }
.tc-form { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin: 6px 0 12px; padding: 12px; background: #f6f8f6; border: 1px dashed var(--border); border-radius: 8px; }
.tc-field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--muted); }
.tc-field-grow { flex: 1; min-width: 220px; }
.tc-field select, .tc-field input { font: inherit; border: 1px solid #9eafa4; border-radius: 6px; padding: 8px; min-height: 40px; background: #fff; }
.tc-mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; font-size: 12px; white-space: nowrap; }
.tc-title-cell { min-width: 180px; white-space: normal; }
.tc-actions-cell { min-width: 200px; }
.tc-badge { display: inline-block; border-radius: 999px; padding: 2px 10px; font-size: 12px; white-space: nowrap; }
.tc-badge-ok { background: #dcf3e2; color: #1d5c33; }
.tc-badge-warn { background: #fdf1dc; color: #8a5a12; }
.tc-badge-err { background: #fdecea; color: #b42318; }
.tc-badge-info { background: #e6ede7; color: #344e40; }
.tc-badge-muted { background: #eef2f7; color: #64748b; }
.tc-hint { font-size: 12px; color: var(--muted); line-height: 1.7; margin: 10px 0 0; }
.tc-audit { margin-top: 16px; border-top: 1px dashed var(--border); padding-top: 12px; }
.tc-audit h5 { margin: 0 0 8px; font-size: 14px; color: #163e32; }
.tc-audit-card { margin-top: 10px; background: #f6f8f6; border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; }
.tc-audit-grid, .tc-modal-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px 18px; margin: 0; }
.tc-audit-grid dt, .tc-modal-grid dt { font-size: 12px; color: var(--muted); }
.tc-audit-grid dd, .tc-modal-grid dd { margin: 2px 0 0; font-size: 13px; line-height: 1.6; word-break: break-all; }
.tc-two-col { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.tc-timeline { list-style: none; margin: 0; padding: 0; max-height: 360px; overflow-y: auto; border: 1px solid var(--border); border-radius: 8px; }
.tc-timeline li { display: flex; flex-direction: column; gap: 3px; padding: 9px 10px; border-bottom: 1px solid #f0f2f5; font-size: 12px; line-height: 1.6; }
.tc-timeline li:last-child { border-bottom: 0; }
.tc-timeline-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; }
.tc-timeline-time { color: var(--muted); font-size: 11px; }
.tc-timeline-type { background: #e6ede7; color: #175849; border-radius: 999px; padding: 0 9px; font-weight: 700; white-space: nowrap; }
.tc-timeline-msg { color: #1f2937; word-break: break-word; }
.tc-timeline-actor { color: var(--muted); font-size: 11px; }
.tc-writeback-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; max-height: 420px; overflow-y: auto; }
.tc-wb-card { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; background: #f6f8f6; }
.tc-wb-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; margin-bottom: 6px; }
.tc-wb-time { color: var(--muted); font-size: 11px; }
.tc-wb-holder { margin-left: auto; color: #163e32; font-size: 13px; }
.tc-wb-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: #344e40; margin-bottom: 4px; }
.tc-wb-summary { margin: 0; font-size: 12px; line-height: 1.7; color: #41564c; }
.tc-modal { width: min(680px, 100%); }
.tc-modal-grid { margin-bottom: 12px; }
@media (max-width: 900px) {
  .tc-session-row { grid-template-columns: 1fr; }
  .tc-two-col { grid-template-columns: 1fr; }
  .tc-timeline li { grid-template-columns: 1fr; }
}
</style>
