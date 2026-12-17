#!/usr/bin/env bash
# watch-pr.sh <PR号> — 收束段 CI 监控标准入口(worktree-pr 步骤 4 引用)。
# 轮询 gh pr checks 至无 pending(30s 间隔);全部 pass/skipping 退出 0,任一 fail 退出 1,无检查项时继续等待。
# 存在动机:gh pr checks --watch 在检查未上报时抢跑退出、statusCheckRollup 结论字段有竞态,
# 现场拼 until 条件已多次踩坑(SKILL-4 收敛,禁再手拼)。
set -uo pipefail
[ $# -eq 1 ] || {
  echo "用法:watch-pr.sh <PR号>"
  exit 2
}
while true; do
  out=$(gh pr checks "$1" 2>&1) || true
  if ! echo "$out" | grep -q "pending" && echo "$out" | grep -q "https://"; then
    echo "$out"
    if echo "$out" | grep -q "fail"; then
      echo "CI 存在失败项,按 SKILL.md 步骤 3 分派规则处置"
      exit 1
    fi
    exit 0
  fi
  sleep 30
done
