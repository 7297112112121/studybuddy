# BUGFIX:pre-close-check.sh 新树全量 Stryker 与无 src 变更照跑

- 编号:FIX-3;日期:2026-12-18;路线:bug_fix 裁决(小半径,A+B 两项,开发者已批准)

## 现象

SKILL-16 收束段(纯 .md diff)跑 `pre-close-check.sh` 超 12 分钟未完成,收束被迫跳过自检直接提 PR。

## 根因

`test:mutation`(Stryker)是链内长时命令,两层放大:

1. **增量基线缺失 → 全量跑**:`reports/stryker-incremental.json` 为本机件不入库,树回收即失;新树首跑无文件即全量(全量基线 59m38s,SKILL-15 实测);
2. **无 src 变更照跑**:mutate 范围已锁定 `src/feature/**`,docs/skill/rules 类 diff 对突变结果零影响,仍全流程执行。

## 修复(A+B,均条件触发)

- **A 调用条件**:`origin/master...HEAD` diff 未命中 `src/` 且未传 `--force-mutation` 时跳过 test:mutation,输出 `SKIP test:mutation(无 src 变更)`;汇总行反映跳过;
- **B 基线借位**:确需跑且树内无增量基线时,从主树(`git rev-parse --git-common-dir` 上级)复制 `reports/stryker-incremental.json` 再跑,恢复约 1 分钟增量复用。

## 回归验证

纯 .md diff 下脚本应输出 3 PASS + 1 SKIP、数分钟内返回;带 src 变更且主树有基线时 test:mutation 走增量(约 1 分钟)。
