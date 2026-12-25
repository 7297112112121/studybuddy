#!/usr/bin/env bash
# CI checkout 前分级:gh api 按 SHA 直取 ci-classify-changes.mjs 执行
# (本地 composite action 未 checkout 不存在,gate 与 docker 作业共用);
# 拉取失败兜底 medium + agents/pm 双开。
# 依赖 runner 环境变量:GITHUB_REPOSITORY、GITHUB_SHA、GITHUB_OUTPUT、RUNNER_TEMP
set -euo pipefail
if ! gh api "repos/${GITHUB_REPOSITORY}/contents/.github/scripts/ci-classify-changes.mjs?ref=${GITHUB_SHA}" -H "Accept: application/vnd.github.raw" -H "X-GitHub-Api-Version: 2022-11-28" > "$RUNNER_TEMP/ci-classify-changes.mjs"; then
  printf 'tier=medium\nchanged_src<<EOF\nEOF\nchanged_feature<<EOF\nEOF\nagents_changed=true\npm_changed=true\n' >> "$GITHUB_OUTPUT"
  exit 0
fi
node "$RUNNER_TEMP/ci-classify-changes.mjs"
