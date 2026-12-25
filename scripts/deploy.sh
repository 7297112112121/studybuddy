#!/usr/bin/env bash
# 服务器端部署脚本（ADR-0018 第二层）：由 Deploy 流水线经原生 ssh 调用，
# 也可手工执行——GitHub Actions 故障时的逃生通道（runbook，ADR-0018 风险缓解）。
#
# 用法：./scripts/deploy.sh <短SHA> <dev|test|pm>
# 前提：当前目录为部署目录 /opt/studybuddy，代码已就位——流水线经
#       git archive + SSH tar 解包交付（2026-11-14 起不再由服务器 git fetch，
#       规避境内服务器到 github.com 的连通性问题；服务器上的 git 克隆保留，
#       GitHub Actions 故障且服务器可达 GitHub 时可手工 fetch+checkout）；
#       docker 已登录 TCR（拉取凭证留在服务器本地）；
#       本地 .env 已提供 POSTGRES_PASSWORD / DATABASE_URL / REDIS_URL /
#       BETTER_AUTH_SECRET（ADR-0022：应用机密只存服务器本地）；
#       pm 目标另需 PM_BETTER_AUTH_SECRET（pm 独立机密）。
# 幂等：重复执行同一 tag 结果一致；失败即中止，旧容器继续运行。
# pm 目标（治理段）：独立 compose project（studybuddy-pm）+ compose.pm.yaml +
#       独立 PG 实例；端口只绑宿主机回环，访问经 SSH 端口转发，零公网暴露。

set -euo pipefail

sha="${1:?用法: deploy.sh <短SHA> <dev|test|pm>}"
env_name="${2:?用法: deploy.sh <短SHA> <dev|test|pm>}"
if [ "$env_name" != dev ] && [ "$env_name" != test ] && [ "$env_name" != pm ]; then
  echo "环境名必须是 dev、test 或 pm，收到：$env_name" >&2
  exit 1
fi

registry="ccr.ccs.tencentyun.com"

# 应用机密预检（ADR-0022）：.env 缺失时 compose 插值也会 fail-fast，
# 此处提前一步给出可读指引，避免半途而废
if ! grep -q '^POSTGRES_PASSWORD=.\+' .env 2>/dev/null; then
  echo "缺少本地 .env 或 POSTGRES_PASSWORD 为空——请在部署目录提供" >&2
  echo "POSTGRES_PASSWORD / DATABASE_URL / REDIS_URL / BETTER_AUTH_SECRET（ADR-0022）" >&2
  exit 1
fi

if [ "$env_name" = pm ]; then
  image="$registry/studybuddy/pm:$sha"
  export APP_PM_IMAGE="$image"
  export PM_PORT="${PM_PORT:-4510}"

  if ! grep -q '^PM_BETTER_AUTH_SECRET=.\+' .env 2>/dev/null; then
    echo "缺少 PM_BETTER_AUTH_SECRET——请在部署目录本地 .env 提供（pm 独立机密，ADR-0022）" >&2
    exit 1
  fi

  compose() { docker compose -p "studybuddy-pm" -f compose.pm.yaml "$@"; }

  # 先拉镜像：拉取失败（网络 / 凭证失效 / 镜像不存在）时旧容器原样运行
  compose pull pm-app postgres

  # 数据库迁移（一次性容器，drizzle migrator 增量应用，记账表 drizzle_pm schema）：
  # 失败即中止——schema 未就绪的 app 不该被拉起，旧容器继续运行
  compose --profile tools run --rm migrate

  # --wait：等待所有 healthcheck 服务变 healthy 才返回；超时失败，旧容器不回滚
  compose up -d --wait --wait-timeout 180

  # 终验：经回环端口探活登录页（healthcheck 同源），即「SSH 隧道访问链路」的本机端
  curl -fsS --max-time 10 "http://127.0.0.1:$PM_PORT/login" >/dev/null

  echo "[pm] 部署完成：$image（宿主机回环 127.0.0.1:$PM_PORT，经 SSH 端口转发访问）"
  exit 0
fi

image="$registry/studybuddy/app:$sha"

# dev/test 共居一台服务器（ADR-0018）：不同 compose project + 不同端口区分
if [ "$env_name" = dev ]; then
  http_port=80
  https_port=443
else
  http_port=8080
  https_port=8443
fi

export APP_IMAGE="$image"
export HTTP_PORT="$http_port"
export HTTPS_PORT="$https_port"

compose() { docker compose -p "studybuddy-$env_name" "$@"; }

# 先拉镜像：拉取失败（网络 / 凭证失效 / 镜像不存在）时旧容器原样运行
compose pull app caddy postgres redis

# 数据库迁移（一次性容器，drizzle migrator 增量应用）：
# 失败即中止——schema 未就绪的 app 不该被拉起，旧容器继续运行
compose --profile tools run --rm migrate

# --wait：等待所有 healthcheck 服务变 healthy 才返回；超时失败，旧容器不回滚（重放历史部署即回滚）
compose up -d --wait --wait-timeout 180

# 终验：经 caddy 公网入口探活（非容器内直连，验证「caddy → app」整条链路）
curl -fsS --max-time 10 "http://127.0.0.1:$http_port/" >/dev/null

echo "[$env_name] 部署完成：$image（http://<服务器IP>:$http_port/）"
