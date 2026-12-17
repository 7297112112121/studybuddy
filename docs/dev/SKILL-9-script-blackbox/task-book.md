# SKILL-9 任务书:脚本黑盒纪律与契约收口

**定位**:把「脚本是黑盒」确立为本项目规则层纪律——AI 只按契约调用 `scripts/` 下脚本,禁读源码;同时收口 codegraph 注入经济(排除低命中目录、零命中不注入、全文降级为指针)。基于 SKILL-8 合并后版本(#227,5c083b8),无上游依赖。

## 背景证据(2026-12-17 主会话实测)

- 会话转录统计:15 次注入 / ~15 次真实提问 ≈ 100% 触发率;去重注入 138,584 字节 ≈ 3.5 万+ token;实际采纳 ≈ 0,两次为负贡献(core.mjs 224 行源码违反黑盒规则、admin-agent-manager.tsx 230 行与提问无关)。
- 根因:hook 对每个 prompt 无差别跑 explore;注入全文源码而非指针;零命中照样输出样板块;索引未排除低命中目录。

## 波次

### 波 1 规则晋级

- `.agents/rules/` 新增「脚本黑盒纪律.md」:禁读清单(调用型脚本)、契约优先级链(技能 references 用法行 > `--help`/die 用法输出 > docs > 请示开发者)、失败处理(stderr → 契约 → 请示,禁读源码调试)、唯一例外(开发者明示「审计/修改脚本源码」)。
- AGENTS.md 挂链接一行。
- 边界:`core.mjs` 等被 import 的库文件非黑盒脚本,但同样不归主会话读;CI 侧脚本(append-event/init-orphan-branch)禁读且无需契约(真源是 workflow yml)。

### 波 2 契约补全

- `scripts/README.md` 一张总契约表:每个 dev-facing 脚本一行(脚本 / 用法 / 关键输出 / 归属技能),不逐脚本写 docs。
- 补 `--help`/usage 缺口:replay.mjs 等无参调用输出用法(以 die/usage 惯例为准,缺则补)。

### 波 3 工具协同(codegraph 注入经济)

实施中裁决(开发者):**取消 hook 自动注入,改为提示词驱动主动调用**——
- 用户级 settings.json 移除 UserPromptSubmit 的 codegraph prompt-hook 配置(环境改动,不入库;过滤包装方案先行实现后经裁决放弃);
- 主动调用契约真源:全局 CLAUDE.md「CodeGraph」节 + AGENTS.md「MCP 工具使用规则」节 + codegraph MCP server instructions,不新增文件;
- 主动调用时避免以 `scripts/` 为 explore/query 目标(黑盒纪律的调用侧延伸);
- 第二梯队两项(触发收窄/命中率度量)随 hook 取消作废。

### 波 4 收口自检

- 按 SKILL-8 交付的 pre-close-check.sh 自举收口(format:check → lint → type-check),一行结论全绿。

## 第二梯队(已作废)

- 命中率度量与触发收窄两项随波 3 hook 取消作废(无自动注入即无注入经济问题);若未来恢复自动注入再行立项。

## 验收标准

1. 规则文件存在且被 AGENTS.md 引用;禁读/优先级链/失败处理/例外四要素齐全。
2. `scripts/README.md` 覆盖全部 dev-facing 脚本;CI 侧脚本标注「CI 专属禁读」。
3. 用户级 hook 自动注入已取消;主动调用契约由既有提示词承载(全局 CLAUDE.md + AGENTS.md),无新增配置文件。
4. pre-close-check.sh 一行结论全绿。

## 范围外

- 业务脚本行为改造;`replay.mjs state` 全量输出过滤(挂账观察);diagnose-ci.sh 立项;第二梯队两项(见上)。

## 执行方式

开发者裁决:本会话(主会话)直接执行,PR 后不写交接块。
