# 步骤 6：事件流准出核对

squash merge 后 ai-state-exit workflow 自动追加 exited 事件(解析 (#N) 反查分支 TYPE-N,无编号分支跳过):

```bash
node scripts/ai-state/replay.mjs trace <TYPE-N>
```

- DoD:trace 终态为 exited;缺失时排查 ai-state-exit 运行记录并重跑,禁止手工编辑事件文件。
