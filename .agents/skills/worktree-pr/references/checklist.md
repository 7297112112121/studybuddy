# worktree-pr 删除自检清单

## 脚本自动项(merge-worktree.sh 删除自检输出 PASS)

- [ ] PR 已 squash merge,`gh pr view` state=MERGED
- [ ] 独立树:工作树已回收(remove-worktree.sh)
- [ ] 独立树:.worktree-ports 记录行已释放
- [ ] 独立树:双库已删(`studybuddy_w<N>`/`studybuddy_agent_w<N>`;docs 树无库名编号跳过)
- [ ] 本地分支与远程分支已删
- [ ] 基分支为 master 时主树在 master 且与 origin/master 拉齐;非 master 时基分支远端引用已拉齐
- [ ] TaskView 状态已为 exited(dependabot 等无编号分支不适用)
- [ ] 收尾报告已输出(PR 链接、squash 提交、已删分支/库、基分支 HEAD、ready 可准入队列)

## 人工核对项

- [ ] 流程走到结束标志(按研发流程纪律映射表核对,如 feat proposal/design 批准、chore ADR 落盘、skill 技能CRUD 完成),无未完工衔接
- [ ] 合并授权经开发者单独确认后执行 merge-worktree.sh
- [ ] 交接块经落盘门确认(落盘 `handoff/<TASK-ID>.md` 或声明「无交接,未落盘」)