#!/usr/bin/env bash
# 等待 CI 基础设施(独立 PG/Redis 容器)就绪;超时打印 infra.log 退出 1。
# 用法: ci-wait-infra.sh [等待秒数,默认 60]
set -euo pipefail
for _ in $(seq 1 "${1:-60}"); do
  if docker exec ci-postgres pg_isready -U studybuddy -d studybuddy >/dev/null 2>&1 \
    && docker exec ci-redis redis-cli ping >/dev/null 2>&1; then
    exit 0
  fi
  sleep 1
done
cat "${RUNNER_TEMP:-/tmp}/infra.log"
exit 1
