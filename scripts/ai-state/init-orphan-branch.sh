#!/usr/bin/env bash
# ai-state 孤儿分支一次性初始化:按硬约束在临时 worktree 内执行
# `git checkout --orphan ai-state && git rm -rf . && mkdir -p events` 的初始化配方,
# 不触碰主树工作区;分支不携带源代码提交历史。
# 用法:bash scripts/ai-state/init-orphan-branch.sh [--push]
#   --push  初始化后推送 origin/ai-state(对外动作,须经开发者批准)
set -euo pipefail

PUSH=0
[ "${1:-}" = "--push" ] && PUSH=1
BRANCH="ai-state"

if [ -n "$(git ls-remote origin "refs/heads/${BRANCH}")" ]; then
  echo "远端已存在 ${BRANCH} 分支,跳过初始化"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'git worktree remove --force "$TMP" 2>/dev/null || true' EXIT

# 借临时 detach worktree 执行孤儿分支配方,主树不动
git worktree add --detach "$TMP" >/dev/null
(
  cd "$TMP"
  git checkout --orphan "$BRANCH"
  git rm -rf . >/dev/null
  mkdir -p events
  # 空目录无法成提交,以占位文件落首个提交
  touch events/.gitkeep
  git add -A
  git commit -m "init: ai-state 事件流孤儿分支(append-only JSONL,CI 唯一写入者)"
)

if [ "$PUSH" -eq 1 ]; then
  git push origin "$BRANCH"
  echo "已推送 origin/${BRANCH}(空事件流,首个事件经 ai-state-register workflow 追加)"
else
  echo "本地 ${BRANCH} 已初始化(未推送):git push origin ${BRANCH}"
fi
