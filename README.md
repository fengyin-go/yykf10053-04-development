# 应急救援记录仪

救援队员离线记录出警任务、人员状态和装备消耗，回站后核对本机留存日志并上传指挥中心。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 任务登记 | `mission` | 任务 | 任务编号、报警时间、事故类型 |
| 出动班组 | `team` | 班组 | 班组编号、值班日期、出勤人员 |
| 伤员登记 | `casualty` | 伤员 | 伤员编号、伤情等级、初步处置 |
| 装备消耗 | `supply` | 装备消耗 | 消耗编号、装备名称、消耗数量 |
| 检伤分类 | `triage` | 检伤 | 检伤编号、分类颜色、处置优先 |
| 区域管控 | `area` | 区域 | 区域编号、管控级别、警戒范围 |
| 生命体征 | `vital` | 体征 | 体征编号、心率读数、血氧浓度 |
| 转运记录 | `transport` | 转运 | 转运编号、伤员编号、目的地院 |
| 危险辨识 | `hazard` | 危险 | 危险编号、危险类型、危险等级 |
| 收队总结 | `debrief` | 总结 | 总结编号、任务编号、经验记录 |
| 通讯记录 | `comm` | 通讯 | 通讯编号、通讯时间、通话对象 |
| 现场气象 | `weather` | 气象 | 记录时间、风向角度、风速读数 |
| 演练记录 | `drill` | 演练 | 演练编号、演练主题、演练日期 |
| 车辆检查 | `gear` | 车辆 | 车辆编号、检查日期、燃油余量 |
| 急救包清单 | `medkit` | 急救包 | 包体编号、物品名称、现有数量 |
| 氧气余量 | `oxygen` | 氧气 | 瓶体编号、当前压力、预估时长 |
| 队员定位 | `position` | 定位 | 定位编号、队员编号、经度坐标 |
| 水源定位 | `hydrant` | 水源 | 水源编号、水源类型、水源压力 |
| 障碍物标记 | `barrier` | 障碍 | 障碍编号、障碍类型、障碍位置 |
| 出警简报 | `report` | 简报 | 简报编号、任务摘要、处置时长 |

## 区域管控 · 警戒接管与接管授权回执

区域管控（`/area`，侧栏另有 `/area/takeover` 专项页）在通用记录表之上，新增了手机交班时的
**警戒接管单 → 区域确认 → 接管授权回执 → 回写班组换岗清单** 闭环，领域逻辑集中在
`frontend/src/domain/guard-takeover.ts`，持久化在 `frontend/src/data/takeover-store.ts`
（localStorage 键 `rescue-logger:guard-takeover:v1`），统一动作入口在
`frontend/src/api/takeover-service.ts`，界面为 `frontend/src/views/area/AreaTakeoverPanel.vue`。

题述场景已按固定时序播种（首次打开即见，重置按钮可回到两种基线）：

- 值守手机 `N12`；`2026-12-06 09:05:00` 乙凭接管单 `JG-N12-NORTH-001`、接管授权回执
  `JGAZ-20261206-001` 接管**北区**（北区班组，凭据 `CRED-N12-北区-乙`）；**南区仍由甲负责**
  （凭据 `CRED-N12-南区-甲`），接管北区不转移南区权限。
- 北区历史换岗回执 `B41/HG-B41-01`、`B42/HG-B42-01` 与南区 `S21/HG-S21-01`、`S22/HG-S22-01`
  均为甲签出，回执永久保留「签出时负责人 + 区域」快照，可按区域分别查询。
- `B48`（甲受理、回执待确认，迟到结果可送达）可依据接管授权回执裁决「继续履行余下步骤」或
  「转交给乙」；`B49`（甲先受理未发回执）在乙接管、手机重开后可**凭原受理号继续签发**
  （回执 `HG-B49-01`，实际签出人=乙），或**从原受理恢复到乙名下重验**（`B49-RV1/HG-B49-RV1-01`）；
  `B50` 是另一笔北区待办，甲的旧页面在接管后尝试新签会被授权闸门以 `FORBIDDEN` 明确拒绝。

权限规则：任何受理 / 签发都用当前页面身份（手机 + 值守人）核对该记录所属警戒区的**有效区域凭据**；
跨区、跨班组、旧凭据复用一律拒绝并给出原因；已签发回执与接管授权回执不可改、不可重复签发，只能查看。
区域确认结果以 `TEAM-NORTH` / `TEAM-SOUTH` 班组行幂等回写到 `rescue-logger:entries` 的 `team`
模块（负责人字段分别为乙 / 甲，附注含接管单与回执号），在「出动班组」页可见。

浏览器控制台暴露了同一套服务 API：`window.__GUARD_TAKEOVER__`
（`auditAcceptNo('B49')`、`issueShiftReceipt(id, ctx)`、`continueWithOriginalAcceptNo`、
`reverifyUnderCurrentHolder`、`createTakeoverOrder`、`confirmTakeoverOrder`、`resetScenario` 等），
便于外部验收脚本直接驱动。界面关键锚点使用 `data-testid`：`guard-takeover-console`、
`switch-session-jia|yi`、`sign-B50`、`continue-B49`、`reverify-B49`、`late-B48`、
`dispose-continue-B48`、`dispose-transfer-B48`、`audit-result/audit-signer/audit-takeover-time`、
`query-receipts-NORTH|SOUTH`、`reset-scenario|reset-before` 等。

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `rescue-logger:entries` 这一项，或调用 `resetModule(模块)`。
