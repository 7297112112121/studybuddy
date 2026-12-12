# worktree-pr 删除自检清单

- [ ] 树内(或主树)工作区干净,改动已全部提交
- [ ] 流程动作完工(proposal/design 批准或实现收口),无未完工衔接
- [ ] PR 已 squash merge,`gh pr view` state=MERGED
- [ ] 独立树:remove-worktree.sh 回收完成——树移除、.worktree-ports 记录行释放
- [ ] 独立树:双库已删(studybuddy_w<N>/studybuddy_agent_w<N>);跳过删库须经开发者同意
- [ ] 本地/远程分支已删,主树在 master 且 `git pull --ff-only` 拉齐
- [ ] 看板移出小 PR 已合并,origin/master 不含本行
- [ ] 收尾报告已输出(PR 链接、squash 提交、已删分支/库、master 新 HEAD)
