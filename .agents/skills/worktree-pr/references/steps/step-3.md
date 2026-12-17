# 步骤 3：处理 PR 提交错误(对照表)

| 症状                                         | 处置                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| `no upstream branch` / 提示先推送            | 回到步骤 2 先 `git push -u origin <branch>`                                         |
| `a pull request for branch X already exists` | 复用既有 PR:`gh pr view <branch> --web` 或带编号继续步骤 4,不新建                  |
| CI 未通过                                    | `gh pr checks` 看失败项;失败日志窄摄取单遍 grep 不落盘:`gh run view --job <失败job> --log-failed \| grep -E '\[warn\]|AssertionError|FAIL \|Tests  |error TS|\[Survived\]|\[NoCoverage\]|mutation score|ELIFECYCLE'`;按结果修复后 push(新提交自动进同一 PR),再等绿灯 |
| 合并冲突                                     | `git fetch origin && git rebase origin/master`,解决后 `git push --force-with-lease` |
| 网络 / SSH 失败                              | 本环境可能需代理(如 `HTTPS_PROXY=http://127.0.0.1:7897`)后重试一次                  |
| 其余未知错误                                 | 原样呈报用户(硬门禁 7)                                                              |

**CI 红分派规则**:主会话只做「失败摘要 + 一句话根因」;机械修复(锁定测试同步、格式化、文案小改)可就地修复重推,需写产品代码或查因的一律打回属主窗口——主会话冷启动排障成本高于属主,禁在收束段展开调试。
