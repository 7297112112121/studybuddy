# BUGFIX:watch-pr.sh 红绿判定在管道下游失效

- 编号:FIX-1;日期:2026-12-17;路线:bug_fix 裁决(大半径)
- 现象:PR #228 收束段,CI 实际有红(Format check fail),主会话以 `watch-pr.sh 228 2>&1 | tail -N` 后台监控收到的退出码为 0,与 worktree-pr step-4 契约「全绿 0/有红 1」矛盾,险些按全绿提请合并,人工 `gh pr checks` 复核拦截。

## 复现记录

受控复现:gh 垫片复刻 #228 实测红表(某检查项 fail、其余 pass),对修复前脚本跑两种调用形态:

| 调用形态 | 输出 | 退出码 |
| --- | --- | --- |
| 直接调用 `watch-pr.sh 228` | 「CI 存在失败项…」 | 1(正确) |
| `watch-pr.sh 228 2>&1 \| tail -5` | 同上 | 0(红被吞,缺陷) |

## 根因

调用侧管道吞码:bash 管道退出码取末位命令(`tail` 返回 0),脚本自身的 `exit 1` 被吞。脚本判定逻辑无缺陷(直接调用红码正确传达)。

## 修复

最小修复,判定逻辑、轮询与退出码语义不动:

- watch-pr.sh 在红/绿两出口各输出末行机器可读标记 `WATCH_RESULT=red` / `WATCH_RESULT=green`;
- worktree-pr step-4 调用契约修订:红绿判定一律以输出末行标记 grep 判定,不依赖退出码;直接调用退出码语义不变。

## 回归证据

gh 垫片四形态矩阵(红/绿 × 直接/管道),修复后全部经标记正确判定:

- 红垫片:直接调用输出 `WATCH_RESULT=red` 且退出 1;管道 `tail -5` 后 `grep 'WATCH_RESULT=red'` 命中;
- 绿垫片:直接调用输出 `WATCH_RESULT=green` 且退出 0;管道 `tail -3` 后 `grep 'WATCH_RESULT=green'` 命中;
- 活体对照:对 PR #228 真实监控一次,收口后输出末行 `WATCH_RESULT=green`、退出 0,与 `gh pr checks 228` 实际全绿一致(该 PR 重推后本轮全过)。
