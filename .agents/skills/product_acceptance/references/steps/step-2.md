# 步骤 2:环境与种子账户准备

**输入**:AC 清单与授权结论。

1. 调用 `run` 技能启动本树全栈(Next + agent-service + PG/Redis),端口/库名只从本树 `.env` 与主树 `.worktree-ports` 读取;
2. 确认种子账户可用:用户名 `海渝`、密码 `123456asd`(由 worktree-create 建树脚本执行 `.agents/skills/worktree-create/scripts/dev-user.sql` 写入);不存在则停止并汇报,禁止手改数据库伪造账户;
3. 使用本树基地址(`BETTER_AUTH_URL` 对应端口)打开应用,确认页面可渲染、登录成功;
4. 准备验收所需测试数据(新建专用会话/日程等),避免污染其他验收或开发数据;
5. 冒烟不过先按 `run` 技能排障;两轮仍红则停止验收并汇报。

**DoD**:全栈就绪,登录成功,种子账户与基地址确认;未跳过启动冒烟。
