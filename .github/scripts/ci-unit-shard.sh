#!/usr/bin/env bash
# 单测分片:无 src 变更退化纯单测,有变更采集覆盖率进 blob
# (覆盖率阈值统一在 gate 的 merge 阶段判定,分片侧置 branches=0)。
# 用法: ci-unit-shard.sh <shard>
# minimal reporter 失败时输出失败用例详情、通过时近静默,避免日志灌入上下文
set -euo pipefail
SHARD="${1:?用法: ci-unit-shard.sh <shard>}"
TOTAL="${UNIT_SHARD_TOTAL:-5}"
if [ -z "${CHANGED_SRC:-}" ]; then
  echo "无 src 变更:退化纯单测,不跑覆盖率门禁"
  npm run test -- --shard=${SHARD}/${TOTAL} --reporter=blob --reporter=minimal
else
  args=""
  while IFS= read -r f; do
    [ -n "$f" ] && f="${f#apps/web/}" && args="$args --coverage.include $f"
  done <<< "$CHANGED_SRC"
  npm run test:report -- --shard=${SHARD}/${TOTAL} --reporter=blob --reporter=minimal \
    --coverage.thresholds.branches=0 $args
fi
