# 步骤 4:CI 监控与错误对照表(收束段 CI 分派与监控)

CI 监控统一走 scripts/watch-pr.sh,禁现场拼轮询条件;红绿以输出末行 `WATCH_RESULT=green|red` 标记为准(grep 判定),不依赖退出码——管道/重定向下退出码取末位命令,不可靠;直接调用退出码语义不变(全绿 0/有红 1)。

| 症状                                         | 处置                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| `no upstream branch` / 提示先推送            | `git -C <树路径> push -u origin <branch>`,重跑 close-worktree.sh                    |
| `a pull request for branch X already exists` | 复用既有 PR(close-worktree.sh 自动复用),不新建                                     |
| CI 未通过                                    | `gh pr checks` 看失败项;失败日志窄摄取单遍 grep 不落盘:`gh run view --job <失败job> --log-failed \| grep -E '\[warn\]\|AssertionError\|FAIL \|Tests  \|error TS\|\[Survived\]\|\[NoCoverage\]\|mutation score\|ELIFECYCLE\|Errors  '`;按结果修复后 push(新提交自动进同一 PR),再等绿灯 |
| 合并冲突                                     | `git fetch origin && git rebase origin/master`,解决后 `git push --force-with-lease` |
| 网络 / SSH 失败                              | 本环境可能需代理(如 `HTTPS_PROXY=http://127.0.0.1:7897`)后重试一次                  |
| 其余未知错误                                 | 原样呈报用户(硬门禁 7)                                                              |

**CI 红分派规则**:主会话只做「失败摘要 + 一句话根因」;机械修复(锁定测试同步、格式化、文案小改)可就地修复重推,需写产品代码或查因的一律打回属主窗口——主会话冷启动排障成本高于属主,禁在收束段展开调试。

**收束段程序性确认项**(CI 修复分派/树回收语义/后续建树顺序)合并为一次呈报,单次裁决;**合并授权(squash merge)不并入,必须单独确认**(外发动作)。

**判绿口径**:全量单测判绿除 Test Files/Tests 行外必看 Errors 行——unhandled error 使「测试全过」仍非零退出并拖垮 Stryker dry-run(AXY-50 run 50250271352 教训)。
