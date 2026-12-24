# 验收报告: ITEM-1 内容纳管

> 黑盒真实验证(真实运行应用 :3103,独立库 pm,证据落 reports/acceptance/ITEM-1/,本文件只留矩阵摘要)。验收日期:2026-12-24。D-ACC-1~3 修复后终态全通过(第三轮)。

## 验收矩阵

| AC | 结论 | 走查记录 | 证据 |
| -- | ---- | -------- | ---- |
| AC-1 管理界面列表+账号 | **通过(修复后)** | 注册双账号 ✓;登录双账号 200 ✓;无会话列表归一 UNAUTHORIZED ✓;有会话列表 `{"ok":true,"data":[]}` ✓ | e-register-acc1/2.json、e-signin-acc1/2.json(200)、e-ac1-list.json |
| AC-2 编辑保存双账号一致 | **通过** | acc1 建 doc 条目双账号初读一致 ✓;acc1 编辑保存(v1→v2)后双账号再读字节一致 ✓ | e-ac2-create.json、e-ac2-read1/2.json、e-ac2-save.json、e-ac2-re1/2.json |
| AC-3 多文件技能包查看编辑 | **通过(修复后)** | 建 package 条目 ✓;新路径 SKILL.md 保存落库 ✓;子目录路径 references/step.md 放行 ✓;详情双账号可见 3 文件且内容一致 ✓;file 表 3 行核实 ✓ | e-ac3-create.json、e-ac3-save1/2-fixed.json、e-ac3-detail-fixed.json、file 表查询记录 |
| AC-4 导出一致 | **通过** | 导出 exportedAt+count ✓;doc→`docs/root/<name>.md`、package→`.agents/skills/<name>/<path>` 映射正确 ✓;导出文件与 API 内容逐字一致 ✓;包多文件结构保持(SKILL.md+references/step.md)✓ | e-ac4-export.json、export-zone/ |
| AC-5 删除双处消失 | **通过(修复后)** | 删除 ✓;列表不再出现 ✓;详情 404 NOT_FOUND ✓;re-export 不再产生 ✓;导出区孤儿文件已清理(docs/root/acceptance-ac2.md 移除,空目录剪除)✓ | e-ac5-delete.json、e-ac5-list.json、e-ac5-detail.json(404)、e-ac5-reexport-fixed.json |
| AC-6 并发提示覆盖/放弃 | **通过** | acc1 存 v2→v3 ✓;acc2 旧版本存 → 409 CONCURRENT_CONFLICT ✓;覆盖路径(GET 最新 v3→PUT)成功 v4 ✓;最终内容 acc2 覆盖版 ✓ | e-ac6-save-acc1.json、e-ac6-stale.json(409)、e-ac6-overwrite.json |

## 缺陷与回流

| # | 缺陷 | 根因(证据指针) | 回流去向 |
| - | ---- | -------------- | -------- |
| D-ACC-1 | 注册成功但 /sign-in/username 恒 401 | registerAccount 直插 credential account 时 `accountId` 误设 username;对照 apps/web 实装应为 userId(better-auth 凭据校验按 userId 查 account) | **已修复**(bug_fix:S-07c 回归测试红→绿;数据修复 UPDATE 2;另补 session 表 ipAddress/userAgent 列+迁移 20261224142539) |
| D-ACC-2 | 多文件包保存:新路径静默丢失+子目录路径被拒 | 双面:① `saveEntry` 仅 `update file where path=targetPath`,路径不存在时命中 0 行仍返回成功并递增版本(缺 upsert);② `entrySaveInputSchema.path` 复用条目名 `NAME_SAFE_RE`(禁 `/`),包内子目录路径(`references/step.md`)被拒,与 AC-3 多文件包目的冲突 | **已修复**(bug_fix 小半径:① saveEntry 按 path 先查后插/改 upsert;② path 校验改 isPackageRelativePath——段级 NAME_SAFE_RE+禁绝对/反斜杠/`.`/`..`;S-16/S-17 红→绿) |
| D-ACC-3 | 删除后导出区残留已删条目旧文件 | 导出实现为「只写 active 集文件」,不清理导出区;C-05「全量快照,与库逐字一致」语义下,导出后导出区应等于 active 集 | **已修复**(开发者裁定=导出时清理孤儿;exportAll 写毕后递归移除 written 集之外文件并剪除清空目录;S-18 红→绿;落盘失败旧快照保留语义不变) |

## 环境备忘

- 基础设施:compose PG/Redis 在位;PM 独立库 `pm` 已建,迁移已应用(含 20261224142539);
- 启动:`DATABASE_URL=postgresql://studybuddy:studybuddy@localhost:5432/pm EXPORT_DIR=<导出区> pnpm dev -p 3103`;
- 测试账号:acc1/acc2(BR-04 余量 1);验收数据:doc 条目 `docs/root/acceptance-ac2`(已删)、package 条目 `.agents/skills/ac3-pkg`(v4);
- 终端中文乱码为 git-bash GBK 控制台显示问题,证据 JSON 均为 UTF-8,比对以字节为准。
