# 实施计划 —— AXY-43 对话传文档

## 1. 头部信息

| 项目 | 内容 |
| ---- | ---- |
| 关联 Proposal | `docs/product/AXY-43-chat-file-upload/proposal.md`(version 1.0,status approved) |
| 设计执行人 | 属主窗口(Claude,海渝监审) |
| 创建时间 | 2026-12-16 |
| 状态 | 待开发 |

> **生命周期提示**:本文件仅用于编码阶段追踪;编码收束(plan_and_implement 收尾)经开发者确认成果后**删除本文件**,不入提交。

## 2. 复用与新建盘点

### 后端

| 模块 / 数据表 / Service / API | 处置 | 落点路径 | 理由 |
| ----------------------------- | ---- | -------- | ---- |
| 触发端点 `POST /api/chat` | 修改 | `src/app/api/chat/route.ts` | 附件派生装配(resolveAttachments),校验拒绝臂复用统一契约切面 |
| chat 域校验真源 | 修改 | `src/feature/chat/validation.ts` | 附件界限常量、判定纯函数、触发/视图契约扩展(无表变更) |
| 域内附件解析 | 新建 | `src/feature/chat/domain/chat-attachments.ts` | md/txt 直读;word 解析库待依赖选型 ADR(C-05) |
| agent-client 触发/历史 | 修改 | `src/share/ai/agent-client.ts` | 乙方案 list[Msg] 装配(主消息元数据+独立附件 Msg);历史滤附件 Msg 还原 file 部件 |
| 附件状态事件契约 | 新建 | `src/share/ai/chat-attachment-events.ts` | 解析失败经瞬态 data part 通知前端 |
| python /chat/ 与框架存储 | 复用 | agent-service(框架承载) | 多 user Msg 全链已离线实验证实可行,零改动 |

### 前端

| 组件 / 布局 / 页面 | 处置 | 草稿条目 | 落点路径 | 理由 |
| ------------------ | ---- | -------- | -------- | ---- |
| 页面路由 | 复用 | 无 | — | ChatRail 挂全局壳,无新增页面 |
| ChatThread | 小改 | 无 | `src/feature/chat/presentation/components/ChatThread.tsx` | 输入区附件入口、气泡附件呈现、失败态挂接 |
| ChatAttachmentButton | 新建 | 无(域内直建,开发者选定 A) | `presentation/components/ChatAttachmentButton.tsx` | 小件强耦合 ChatThread |
| ChatAttachmentChips | 新建 | 无(同上) | `presentation/components/ChatAttachmentChips.tsx` | 已选附件 chip |
| ChatAttachmentFailed | 新建 | 无(同上) | `presentation/components/ChatAttachmentFailed.tsx` | alert 语义失败提示块 |

## 3. 场景与契约映射表

| 场景编号 | 场景描述 | 后端签名 / 文件 | 前端组件 / 函数 | 测试用例 |
| -------- | -------- | --------------- | --------------- | -------- |
| S-1 | 基本流:附文件发送并获 AI 回应 | `chatTriggerSchema` 派生 @ validation.ts;`triggerChat` 装配 @ agent-client.ts | `send` / ChatThread | `ChatThread.attachments.test.tsx` 发送携 files;`chat-attachment-trigger.test.ts` md 装配(红靶);人工抽验 |
| S-2 | 扩展名拒绝(BR-01) | `parseAttachmentExtension` @ validation.ts | `handleFilesSelected` @ ChatThread | `validation-attachments.test.ts` it.each;ChatThread 扩展名文案;接口拒绝臂 |
| S-3 | 附件数超限(BR-02) | `chatTriggerSchema` refine | 同上 | validation-attachments;接口拒绝臂 |
| S-4 | 大小超限(BR-03) | `attachmentDataUrlByteSize` @ validation.ts | 同上 | validation-attachments;接口拒绝臂 |
| S-5 | 空文件拒绝(BR-08) | 同上 | 同上 | validation-attachments;接口拒绝臂 |
| S-6 | 解析失败态(BR-04) | `extractAttachmentText` @ domain/chat-attachments.ts;`resolveAttachments` @ route.ts | 失败标记(onData 分支)+ ChatAttachmentFailed | domain 红靶;ChatThread 失败事件用例 |
| S-7 | 移除重附重发(BR-06) | — | `handleRemoveAttachment` / `handleRemoveRetry` @ ChatThread | ChatThread chip 移除;重发链路 e2e(实现期) |
| S-8 | 服务端兜底 | `chatTriggerSchema` refine | — | 接口拒绝臂 4 例(直调 route) |
| S-9 | 历史重放/跨设备(BR-05) | `listSessionMessages` 还原 @ agent-client.ts | `toUiMessages` + 气泡附件呈现 @ ChatThread | `agent-client-attachments.test.ts`;ChatThread 历史用例;真依赖落库归 e2e/人工 |
| S-10 | 注入防护 | 附件文本块标记形态(agent-client 装配) | — | 抽验用例(实现期,design 约束:引用材料形态) |
| S-11 | python/LLM 失败 | 既有失败态复用 | 既有失败重试行 | 无新增靶(沿用) |
| S-12 | 越权 | 既有归属校验复用 | — | 无新增靶(沿用既有直证) |

## 4. 接口契约与数据模型变更

| 契约 / 模型文件 | 变更类型 | 变更摘要 | 迁移状态 |
| ---------------- | -------- | -------- | -------- |
| `src/feature/chat/validation.ts` | 修改 | 附件常量与判定纯函数、chatTriggerSchema 附件派生与四项 refine、chatMessageViewSchema text/file 部件并集、Msg 附件元 read-back、触发附件 DTO | 不涉及迁移(无表变更) |
| `src/feature/chat/domain/chat-attachments.ts` | 新建 | extractAttachmentText 骨架 | 不涉及 |
| `src/share/ai/chat-attachment-events.ts` | 新建 | 瞬态附件状态部件契约 | 不涉及 |
| `src/share/ai/agent-client.ts` | 修改 | triggerChat list[Msg] 装配(乙方案)、listSessionMessages 附件滤除与还原 | 不涉及 |
| `src/app/api/chat/route.ts` | 修改 | resolveAttachments 解析装配 | 不涉及 |
| `src/share/locales/zh-CN/chat.json` | 修改 | attachment 组与四条 error 文案键 | 不涉及 |

业务语义项(界限常量、文案键、扩展名清单含 .doc)均经开发者裁决确认;纯技术默认值:**无**(accept 串由允许清单派生,同源)。

## 5. TDD 脚手架状态确认(Checklist)

- [x] 测试用例已全部落盘;红态:9 例断言失败型(解析 2 + 接口装配 2 + 前端链路 5),无编译错误型红;契约锁定用例(validation-attachments 10 例、agent-client-attachments 3 例、接口拒绝臂 4 例、组件样式蓝本 6 例)为绿——schema/wire/样式蓝本属设计产出,非业务逻辑
- [x] 编译 / 类型检查通过(`npm run type-check` 绿)
- [x] 业务逻辑为空:extractAttachmentText 与 ChatThread 事件处理均为 TODO 壳;resolveAttachments 为装配壳(状态判定依赖解析结果)
- [x] 前端项目可编译渲染(无新增页面,ChatThread 骨架挂接完成)
- [x] 前后端契约一致(视图 file 部件与 Msg 元 read-back 同源 validation.ts)
- [x] 覆盖度经开发者确认(2026-12-16,暂停门四批准;契约微调:组件 Props 增补文案/accept 形态,已随门追认)

## 6. 开发任务拆解(Checklist)

### 后端(补全逻辑,让测试全绿)

- [x] T1 补全 `extractAttachmentText`(md/txt UTF-8 直读;data URL 解码),使 `chat-attachments.test.ts` md/txt 两例转绿;「无法解析返回 null」用例保持绿
- [x] T2 依赖选型 ADR(C-05):ADR-0046 mammoth@1.13.1+word-extractor@1.0.4 已批准;依赖经开发者豁免随故事分支安装(不独立 PR);word 分支回填+库边界 mock 用例 5 例(2 成功/2 抛错/入参断言并入);`resolveAttachments` 无需改动(状态判定已接线)
- [ ] T3 实现触发端点失败臂的瞬态部件注入(route.ts 经 UI message stream 写 `data-attachment-status`,载荷经 `chatAttachmentStatusDataSchema`),e2e/接口补充断言
- [ ] T4 e2e 用例(实现期):S-1 附件气泡呈现、S-6/S-7 失败提示与移除重发、S-9 重登录历史含附件(锚 ARIA 契约;真依赖门控)

### 前端(完善细节,对接契约)

- [x] T5 实现 `handleFilesSelected`(File→dataUrl 转换、四项校验、文案呈现与 chip 装配)与 `handleRemoveAttachment`,使 ChatThread「选择合法文件」「扩展名拒绝」两例转绿
- [x] T6 实现 send 附件传递(pendingAttachments → FileUIPart dataUrl 入 sendMessage files),使「发送携 files」用例转绿
- [x] T7 实现 `toUiMessages` 已就位,补历史气泡呈现回归核对(「历史载入」用例转绿)
- [x] T8 实现 onData 失败标记分支(setMessages 更新对应附件部件 status=failed),使「附件失败状态事件」用例转绿;实现 `handleRemoveRetry`(预填可读附件,失败标记保留,BR-06 经披露确认)
- [ ] T9 S-10 注入防护抽验:附件内容含指令性文本的对话抽验记录(word 解析库落地后一并覆盖 word 载体)

## 7. 开发者确认记录

| 轮次 | 日期 | 确认人 | 结论 |
| ---- | ---- | ------ | ---- |
| 待填 | — | 海渝 | — |
