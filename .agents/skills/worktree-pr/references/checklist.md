# worktree-pr 删除自检清单

- [ ] 树内(或主树)工作区干净,改动已全部提交
- [ ] 流程走到结束标志(按研发流程纪律映射表核对,如 feat proposal/design 批准、chore ADR 落盘、skill 技能CRUD 完成),无未完工衔接
- [ ] PR 已 squash merge,`gh pr view` state=MERGED
- [ ] 独立树:remove-worktree.sh 回收完成——树移除、.worktree-ports 记录行释放
- [ ] 独立树:双库已删(studybuddy_w<N>/studybuddy_agent_w<N>);跳过删库须经开发者同意
- [ ] 本地/远程分支已删;基分支为 master 时主树在 master 且 `git pull --ff-only` 拉齐,非 master 时主树停在 master、基分支已推送拉齐
- [ ] exited 事件已在事件流(dependabot 等无编号分支不适用)
- [ ] 收尾报告已输出(PR 链接、squash 提交、已删分支/库、基分支新 HEAD)
