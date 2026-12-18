# 核心实现设计方案:AXY-50 系统预定义 agent

> product_design 第 3 步确认后落盘(2026-12-18,开发者确认);随第 8 步设计产出一并提交。依据:proposal v1.0(approved)+ 复用盘点 + 组件草稿 studybuddyui/components/preset-agent-section/。

## 1. 数据流向

```
定义文件(src/config/preset-agents/index.ts,TS 常量数组,import 静态随镜像分发)
  → feature/preset-agent/domain/preset-registry.ts 运行时校验
    (adminAgentChatConfigSchema 同源校验,失配条目剔除 + pino 留痕,BR-06)
  → application/usecases/queries.ts listPresetAgents()
    (文件清单 × 来源登记表[当前管理员在册行] 合并 added/agentId)
  → GET /api/admin/preset-agents(withAdminApiContract 守卫 + 响应复验)
  → presentation/store.ts loadPresetAgents() → components/PresetAgentSection.tsx 展示
```

写链:

- **添加(两步事务式)**:PresetAgentSection[添加] → store.addPresetInstance(presetId) → requests → POST /api/admin/preset-agents/[presetId]/instance → service.addPresetInstance:①登记表 INSERT(presetId+userId,唯一约束抢占,冲突 → PRESET_ALREADY_ADDED)②share/ai agent-client 调框架创建(快照内容,属主=当前管理员会话)→ 成功回填 agentId;②失败回滚删除①行。成功后前端复用 admin store loadAgents() 刷新(实例未发布态出现)。
- **换绑(窄契约)**:AgentConfigForm 只读态(仅模型绑定可选)→ PUT /api/admin/agents/[agentId]/model-binding → service.updatePresetAgentModelBinding:登记表校验(是预定义实例 + 属主=当前管理员)→ model-config 域既有绑定写逻辑更新绑定表 → 刷新。普通实例继续走既有 PATCH 端点,契约零改动。
- **删除**:复用 DELETE /api/admin/agents/[agentId] 既有级联;删除链 service 新增清理臂:按 agentId 删来源登记行(释放防重,可重加)。

## 2. 模块分工

### 新建 `src/feature/preset-agent/`(域,与 agent-publish 平级)

| 文件 | 职责 |
| --- | --- |
| `domain/preset-registry.ts` | 定义文件唯一消费面:条目数组 + 校验纯函数(失配剔除) |
| `validation.ts` | wire 契约:清单视图(presetId/name/description/added/agentId?)、添加回执、换绑入参;文件条目复用 adminAgentChatConfigSchema 同源校验 |
| `error.ts` | 域错误码(PRESET_ALREADY_ADDED、PRESET_MISSING、PRESET_NOT_INSTANCE 等) |
| `infrastructure/db/preset-agent-schema.ts` | 来源登记表:preset_id、user_id、agent_id、created_at;唯一约束 (preset_id, user_id);经 src/db/schema.ts barrel 对外 |
| `application/usecases/queries.ts` | 清单合并读 |
| `application/usecases/service.ts` | 添加两步事务、换绑属主校验 |
| `requests.ts` | 统一接口客户端:清单/添加/换绑 URL、方法、组装、响应复验 |
| `presentation/store.ts` | preset 切片:清单、添加在途/失败态、action |
| `presentation/components/PresetAgentSection.tsx` | 区段组件(草稿蓝本:studybuddyui/components/preset-agent-section/) |
| `index.ts` | barrel 唯一公共契约出口 |

### 新建 `src/config/preset-agents/index.ts`

预定义定义文件(开发者维护):条目数组 `{ presetId, name, description, systemPrompt?, chatConfig? }`;不含模型绑定与凭据;TS 常量(编译期类型 + 运行时 zod 双校验,2026-12-18 开发者选定)。

### 修改(非契约破坏)

- `src/config/routes.ts`:新增 presetAgents GET、presetAgentInstance POST、apiAdminAgentModelBinding PUT 三条端点词汇
- `src/db/schema.ts`:barrel 追加 preset-agent 登记表 re-export
- admin 域:AgentManagerPanel(插入区段 + props 通道)、AgentConfigForm(只读禁用态 + 「预定义」标记)、AdminAgentsClient(接线 preset store)、admin store(预定义实例只读分支)
- 删除链 service:登记行清理臂
- `src/share/locales`:admin.preset 文案键
- python 侧零改动(ADR-0034)

## 3. 调用链

- 前端主线:PresetAgentSection onAdd → preset store action → requests(fetchPresetAddInstance)→ 成功 → admin store loadAgents();失败 → 就地错误态(UNAUTHORIZED 走统一失败分支跳登录)
- 后端主线:route 壳(src/app/api/admin/preset-agents/...)→ withAdminApiContract(zod 复验)→ usecase → [登记表(drizzle) | share/ai agent-client(框架创建)] → PostgreSQL / 框架库(studybuddy_agent)

## 4. 错误传播

| 失败类 | 传播路径 | 终点呈现 |
| --- | --- | --- |
| 文件校验失配 | registry 剔除条目 + pino 留痕 | 清单缺条目/空态(BR-06),不阻断 |
| 防重冲突(唯一约束抢占失败) | usecase 捕获 → PRESET_ALREADY_ADDED | 区段按钮已添加态 + 行内提示 |
| 框架创建失败 | usecase 回滚登记行 → AI 域错误码归一 | 行内红字提示,可重试 |
| 换绑越权(非属主/非预定义实例) | usecase 校验 → 域错误码 | 表单保存错误条 |
| 非管理员访问 | withAdminApiContract 既有 401/403 | 统一失败分支策略 |

## 5. 约束回执

- BR-01 清单只读:定义文件无写端点;BR-02 防重:唯一约束+服务端原子判定;BR-03 白名单:换绑窄端点为唯一变更通道,既有 PATCH 服务端按登记表拒绝预定义实例的非白名单整表单提交(双保险);BR-04 发布闸门复用;BR-05 删除清理臂释放;BR-06 失配剔除+空态。
- 测试基线沿用 ADR-0036/0037/0040;全局公共文件(routes.ts/schema.ts)本树属主窗口修改(TR-03)。
