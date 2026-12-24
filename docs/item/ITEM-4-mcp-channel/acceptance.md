# 验收报告: ITEM-4 AI 通道

> 黑盒真实验证(真实运行应用 :3103,MCP 走真实 JSON-RPC/streamable HTTP 通道,证据落 reports/acceptance/ITEM-4/,本文件只留矩阵摘要)。验收日期:2026-12-25。

## 验收矩阵

| AC | 结论 | 走查记录 | 证据 |
| -- | ---- | -------- | ---- |
| AC-1 AI 查询返回当前内容 | **通过** | MCP tools/call get_entry 查询技能包 ac3-pkg:isError 无,聚合信息+子目录文件(SKILL.md/references/step.md)与库内容逐字一致 ✓ | e-ac1-getentry.sse |
| AC-2 AI 新建/修改生效且双通道可见 | **通过** | MCP create_entry(mcp-accept-doc)+save_entry(v1→v2→v3 中文正文)✓;UI 通道 GET /api/entries(cookie 会话)可见 ✓;CLI 通道 GET /api/sync/pull(Bearer)内容逐字一致 ✓ | e-ac2-create.json、e-ac2-get.sse、e-ac2-syncpull2.json |
| AC-3 AI 与界面并发取号不撞 | **通过** | 同类型(ITEM)三连取:AI(MCP)=1、界面(cookie)=2、AI=3,各得不同编号零重复(域层 FOR UPDATE 事务承载)✓ | e-ac3-ai.sse、e-ac3-ui.json |
| AC-4 凭证失效明确提示 | **通过** | 无 token/错 token 两形态均 401+归一文案「请重新配置 token」,非堆栈 ✓ | e-ac4-notoken.json、e-ac4-badtoken.json |

## 观察项(非缺陷)

| # | 现象 | 处置建议 |
| - | ---- | -------- |
| O-1 | 401 文案前缀与映射文案重复(「凭证缺失或失效:凭证缺失或失效,请重新配置 token」) | 文案去重小改,随下次实现轮顺手收 |
| O-2 | 验收输入经 git-bash GBK 控制台直发中文会落库乱码(输入侧编码问题,非应用缺陷;文件体 UTF-8 直发无此问题) | 验收手法记录:中文请求一律 --data-binary @UTF-8 文件 |

## 环境备忘

- dev :3103(PM_DATABASE_URL=postgresql://studybuddy:studybuddy@localhost:5432/pm);
- MCP 通道:POST /api/mcp,Bearer token(acc1 探针令牌已入 cli_token);UI 会话:ui1(BR-04 名额 2/3,验证后残留);
- 端点轨残留测试用户 pm_num_endpoint_test 已清理(ITEM-3 L-08 无 teardown 残留);
- 验收数据:mcp-accept-doc(docs/root,残留)、ITEM 类型已发 3 号(1/2/3 占用)。
