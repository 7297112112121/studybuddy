#!/usr/bin/env bash
# E2E 准备段:build / Playwright 安装 / 基础设施就绪与迁移 / agent 库与 agent-service 并行准备。
# 依赖 runner 环境变量:RUNNER_TEMP、AGENT_SERVICE_TOKEN
set -euo pipefail
echo "[prepare] 启动 build / Playwright 安装"
(
  npm run build > "$RUNNER_TEMP/build.log" 2>&1
) &
build_pid=$!
(
  install_ok=0
  for attempt in 1 2 3; do
    if timeout --kill-after=10 240 pnpm --filter studybuddy exec playwright install --with-deps chromium \
      > "$RUNNER_TEMP/playwright-install.log" 2>&1; then
      install_ok=1
      break
    fi
    echo "Playwright 安装第 $attempt 次失败或超时"
    if [ "$attempt" != "3" ]; then
      sleep 5
    fi
  done
  if [ "$install_ok" != "1" ]; then
    exit 1
  fi
) &
pw_pid=$!
echo "[prepare] 等待基础设施"
bash "$(dirname "$0")/ci-wait-infra.sh" 60
echo "[prepare] 数据库迁移"
migrate_ok=0
for attempt in 1 2 3; do
  if npm run db:migrate > "$RUNNER_TEMP/migrate.log" 2>&1; then
    migrate_ok=1
    break
  fi
  echo "迁移尝试 $attempt 失败"
  sleep 2
done
if [ "$migrate_ok" != "1" ]; then
  cat "$RUNNER_TEMP/migrate.log"
  exit 1
fi
echo "[prepare] 创建 agent 库"
agent_db=""
for _ in $(seq 1 10); do
  if agent_db="$(
    PGPASSWORD=studybuddy psql -h localhost -U studybuddy -d studybuddy \
      -tAc "SELECT 1 FROM pg_database WHERE datname = 'studybuddy_agent'" 2>/dev/null
  )"; then
    break
  fi
  sleep 1
done
if [ "$agent_db" != "1" ]; then
  PGPASSWORD=studybuddy psql -h localhost -U studybuddy -d studybuddy \
    -c "CREATE DATABASE studybuddy_agent"
fi
echo "[prepare] 启动 agent-service"
(
  pip3 install --quiet uv
  cd services/agent-service
  uv sync --frozen --no-dev
  AGENT_SERVICE_TOKEN="$AGENT_SERVICE_TOKEN" \
    NEXT_INTERNAL_URL=http://127.0.0.1:3000 \
    nohup uv run uvicorn app:app --host 127.0.0.1 --port 8000 \
    > uvicorn.log 2>&1 &
  for _ in $(seq 1 60); do
    if curl -sf http://127.0.0.1:8000/health >/dev/null; then
      exit 0
    fi
    sleep 1
  done
  cat uvicorn.log
  exit 1
) &
agent_pid=$!
echo "[prepare] 等待 build"
if ! wait "$build_pid"; then
  echo "build 失败"
  cat "$RUNNER_TEMP/build.log"
  exit 1
fi
echo "[prepare] 等待 Playwright 安装"
if ! wait "$pw_pid"; then
  echo "Playwright 安装失败"
  cat "$RUNNER_TEMP/playwright-install.log"
  exit 1
fi
echo "[prepare] 等待 agent-service 就绪"
if ! wait "$agent_pid"; then
  echo "agent-service 启动失败"
  exit 1
fi
echo "build, playwright and agent-service ready"
