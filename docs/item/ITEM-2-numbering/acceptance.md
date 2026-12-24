# 验收报告: ITEM-2 编号分发

- 日期:2026-12-24
- 故事:<../story>(AC-4/AC-5 为 2026-12-24 修订版)
- 实现记录:<../plan>
- 验收方式:真实应用黑盒走查(Playwright 真实浏览器 + 公开接口核对)
- 基地址/环境:本树 http://localhost:3103(apps/pm dev);数据库为 pm 独立库(树 `.env` DATABASE_URL 已由 studybuddy_w3 修正指向 pm,见「环境说明」);登录账户 pm_num_endpoint_test(接口轨自注册账户;dev-user.sql 与 pm auth-schema 不匹配,L-06)
- 真实模型授权:不适用(无 AI 场景)

## 验收标准矩阵

| AC | 摘要 | 结论 | 证据 | 备注 |
| -- | ---- | ---- | ---- | ---- |
| AC-1 | 登录后类型列表含内置三项,可新增自定义类型 | 通过 | reports/acceptance/ITEM-2/AC-01-list.png | USER/ADMIN/ITEM 带内置标记;新增 WTK 成功入列 |
| AC-2 | 取号=现有最大+1,旧号不再发出 | 通过 | reports/acceptance/ITEM-2/AC-02-issue.png | WTK 连续取号 WTK-1→WTK-2,已发计数 0→2 |
| AC-3 | 两窗口先后取号各得不同编号 | 通过 | reports/acceptance/ITEM-2/AC-03-two-windows.txt | 窗口 B 得 WTK-3、窗口 A 得 WTK-4,互异且均入占用列表 |
| AC-4 | 占用列表显示编号与占用状态 | 通过 | reports/acceptance/ITEM-2/AC-04-issued.png | WTK-1~4 全部显示「已占用」与时间戳(用途标记免,D-02) |
| AC-5 | 全类型可软删,确认弹窗,占用记录保留 | 通过 | reports/acceptance/ITEM-2/AC-05-after-delete.png、AC-05-delete.txt | 确认弹窗文案核对;删后列表消失;公开接口核对占用 5 条(WTK-1/2/3/4/101)保留可查 |
| AC-6 | 录入基线后取号顺延不回撞 | 通过 | reports/acceptance/ITEM-2/AC-06-baseline.png | WTK 基线 0→100,取号得 WTK-101(未回撞 1~4) |

## 未通过 / 阻塞项

无。

## 验收结论

验收通过:6/6 AC 全部真实验证通过(2 窗口取号互异、基线顺延、软删占用保留均实证)。

## 环境说明(非验收项,登记偏差)

1. 树 `.env` DATABASE_URL 原指向 studybuddy_w3(worktree 脚本按旧约定分配),与 pm 独立库设计(C-01)及 drizzle 配置默认(pm)双源冲突;验收前已改为 pm 并重启。库指向统一待 worktree-create 脚本对 pm 独立库适配(与 L-06/L-05 同批,部署故事处理)。
2. 编号域迁移(20261224153508)与种子 SQL 已同时落 pm 库;studybuddy_w3 因迁移日志冲突未套用 pm 迁移(该库无 entry 表,非 pm schema 完整库)。
3. 类型列表展示顺序未固定排序(实现无 orderBy),多次刷新顺序可能变化——观感问题,不影响 AC,已记 B-02 同批观察项。

## 复盘衔接

建议:否。链路一次走通,仅环境适配类发现(已登记);如需沉淀「接口直调桩面(next/headers/Origin)」经验可选 product_retro,否则径走 worktree-pr 收束(ITEM 前置检查中止需特批手工收束,同 ITEM-1)。
