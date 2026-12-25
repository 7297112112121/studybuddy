#!/usr/bin/env bash
# 静态检查与接口测试并行:format/lint/type-check 后台跑,
# infra 就绪(等待 90s)后跑接口测试,收尾 wait 静态组收并失败。
set -euo pipefail
(
  npm run format:check
  npm run lint
  npm run type-check
) &
static_pid=$!
bash "$(dirname "$0")/ci-wait-infra.sh" 90
npm run test:endpoint
wait "$static_pid"
