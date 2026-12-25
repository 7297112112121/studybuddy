#!/usr/bin/env bash
# 合并单测分片 blob 报告并执行增量覆盖率阈值(统一在 merge 阶段判定,分片只采集)。
# 依赖 runner 环境变量:CHANGED_SRC(无 src 变更时为空,退化纯合并不跑覆盖率门禁)
set -euo pipefail
if [ -z "${CHANGED_SRC:-}" ]; then
  npm run test -- --merge-reports --reporter=minimal --reporter=json --outputFile.json=coverage/unit-results.json
else
  args=""
  while IFS= read -r f; do
    [ -n "$f" ] && f="${f#apps/web/}" && args="$args --coverage.include $f"
  done <<< "$CHANGED_SRC"
  npm run test:report -- --merge-reports $args \
    --reporter=minimal --reporter=json \
    --outputFile.json=coverage/unit-results.json
fi
