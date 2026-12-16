# 步骤 4：登记核对(task_registered,全编号类型)

create 事件自动登记(ai-state-register workflow 从分支名解析 task_id,--if-absent 幂等),核对:

```bash
node scripts/ai-state/replay.mjs trace <TYPE-N>
```

漏触发才手动补偿(workflow_dispatch 兜底;与自动登记竞态时后到者跳过):

```bash
gh workflow run ai-state-register.yml -f task_id=<TYPE-N>
gh run list --workflow=ai-state-register.yml -L 1
```

workflow 运行失败按 worktree-pr 的错误对照表思路处置(重跑 workflow,禁手工编辑事件文件)。

- DoD:`replay.mjs trace <TYPE-N>` 含 task_registered 事件。
