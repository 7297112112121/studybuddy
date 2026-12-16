# 核心实现设计方案 —— AXY-49 管理员配置全站默认背景与动画开关

> 上游:proposal version 1.0(approved,2026-12-17)。本文档只写数据流向、模块分工、调用链与错误传播,不写代码;设计本体以契约/测试/骨架承载。

## 1. 数据流向

### 写链(管理员即改即存)

```
面板切换控件 → presentation/store 写 action → requests.ts(PUT)
→ /api/admin/background-config 端点壳 → 契约切面复验(wire schema)
→ application/service.upsert(写库单行 upsert) → 回新配置值
→ store 写自身 → 控件定值 + 成功反馈
```

### 读链 A(全站呈现,AC-2/3/5)

```
任意页面请求(含未登录) → 根布局 RSC(layout.tsx) → queries.read(直调 db)
→ 无记录按 BR-04 回退(星点+关) → candidate/animationOn 传入 AppBackground
→ 渲染对应候选;动画由 data-animation 属性 + CSS 级联决定
```

### 读链 B(面板回显,AC-1)

```
/admin/background 薄壳 → 面板组件 mount → store 初始化 action
→ requests.ts(GET) → queries.read → 回显当前值(同一回退逻辑)
```

## 2. 模块分工

| 层 | 落点 | 职责 |
| ---- | ---- | ---- |
| 新域 | `src/feature/site-background/` | `infrastructure/db/site-background-schema.ts`(单例行表,经 `src/db/schema.ts` barrel 对外);`application/usecases/`(queries 读+回退 / service 写);`validation.ts`(wire 契约+候选枚举判定);`requests.ts`(GET/PUT 请求层);`presentation/store.ts`(面板状态:取数+即改即存 action);`presentation/components/BackgroundConfigPanel.tsx` |
| 端点壳 | `src/app/api/admin/background-config/route.ts` | GET/PUT,session 管理员校验 + 契约切面 |
| 修改 | `src/db/schema.ts`(+export);`src/config/routes.ts`(页面路由 `adminBackground` + 端点 `adminBackgroundConfig`);`src/app/layout.tsx`(读配置传参);`src/components/AppBackground.tsx`(加 `animationEnabled` 入参,候选键与挂接口不变);`src/app/globals.css`(`[data-animation="off"]` 静止规则);`AdminSidebar.tsx`(菜单项);i18n 文案 | 扩展既有接入点 |

设计要点:

- **BR-03 双闸走 CSS 级联**:`[data-animation="off"]` 静止规则与 `prefers-reduced-motion` 媒体查询并列,任一命中即 `animation: none`,两输入天然叠加,无闪变面(TR-03 缓解)。
- `DEFAULT_BACKGROUND_CANDIDATE` 常量保留,承载 BR-04 回退语义。
- **根布局读取约束**:不得引入跨请求静态缓存(否则 AC-5 失效),读取走每次请求的动态语义;cacheComponents 下的 cache profile 归编码期对齐 Next.js 16 文档核验。

## 3. 调用链

- **前端写主线**:`BackgroundConfigPanel` 切换 → store action `updateCandidate`/`updateAnimationEnabled` → `fetchUpdateSiteBackgroundConfig`(PUT)→ route.ts → `service.upsertSiteBackgroundConfig` → db → 回包 → store 写自身 → UI。
- **服务端读主线**:请求 → 根布局 → `queries.readSiteBackgroundConfig` → `AppBackground`。
- **面板读主线**:薄壳 → 面板 mount → store 初始化 action → GET → queries → 回显。

## 4. 错误传播

| 失败类 | 路径 | 终点呈现 |
| ---- | ---- | ------ |
| 校验失败(候选非枚举) | 契约切面 → 统一错误码 → requests 复验 → store 错误态 | 面板错误提示 + 控件回显原值 |
| 权限拒绝 | 布局守卫(页面)/ 端点 session 校验(API)→ 统一拒绝码 | 页面:既有送登录页;API:面板错误提示 |
| 下游异常(db 不可达,写) | usecase 抛 → 端点壳错误映射 → 5xx | 控件回滚上次成功值 + 错误提示(即改即存失败语义,门一裁定③) |
| 下游异常(db 不可达,呈现读) | queries 回退分支 | BR-04 默认值呈现,不白屏(8.3 可靠性目标) |

## 5. 决策记录(设计期)

| # | 日期 | 决策 | 理由 |
| - | ---- | ---- | ---- |
| 1 | 2026-12-17 | 面板保存模型为即改即存,无保存按钮 | 开发者裁定(门一) |
| 2 | 2026-12-17 | 管理面板组件直接新建,不走 component-draft | 两项控件组合,无新视觉语言,参照既有 admin 面板形态(门二) |
| 3 | 2026-12-17 | BR-03 双闸以 CSS 级联实现,不写判定函数 | 两源并列天然叠加,消 TR-03 闪变面(门三) |
| 4 | 2026-12-17 | 呈现读取走根布局 RSC 直读 usecase,不新增公开端点 | AC-2 全站一致含未登录页面,避免公开只读端点缓存面(门二/三) |
