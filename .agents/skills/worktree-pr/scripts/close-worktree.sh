#!/usr/bin/env bash
# close-worktree.sh — worktree-pr 收束门禁前动作链(仅主树执行):
# 前置检查 → 本地预检(pre-pr-check.sh) → 推送/创建或复用 PR → watch-pr.sh 等 CI → TaskView 准入登记 → 停在合并授权门。
# 不含合并/回收动作;开发者单独确认合并授权后,执行门禁后脚本 merge-worktree.sh <树名>。
# 用法:
#   bash .agents/skills/worktree-pr/scripts/close-worktree.sh <树名> [选项]
#   bash .agents/skills/worktree-pr/scripts/close-worktree.sh studybuddy-wt-AXY-33
# 选项:
#   --pr-title <标题>  PR 标题(缺省取树内最新提交 subject)
#   --pr-body <正文>   PR 正文(缺省自动生成:改动范围+测试情况)
#   --base <基分支>    覆盖基分支(缺省回读 .worktree-ports 第 6 列;无记录行默认 master)
# 输出末行:CLOSE_RESULT=awaiting_merge_authorization | failed
# 退出码:0=awaiting_merge_authorization;1=failed
set -uo pipefail

fail() { echo "错误:$1" >&2; echo "CLOSE_RESULT=failed"; exit 1; }

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || fail "不在 git 仓库内"
cd "$toplevel"
common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || fail "不在 git 仓库内"
[[ "$common_dir" == ".git" ]] || fail "请在主工作树(主目录)执行本脚本"

name=""; pr_title=""; pr_body=""; base_override=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --pr-title) [[ $# -ge 2 ]] || fail "--pr-title 缺少参数"; pr_title="$2"; shift 2 ;;
    --pr-body) [[ $# -ge 2 ]] || fail "--pr-body 缺少参数"; pr_body="$2"; shift 2 ;;
    --base) [[ $# -ge 2 ]] || fail "--base 缺少参数"; base_override="$2"; shift 2 ;;
    --yes-merge|--skip-precheck) fail "该选项已拆分到门禁后脚本:开发者确认合并授权后执行 merge-worktree.sh <树名>" ;;
    -*) fail "未知选项:$1" ;;
    *) [[ -z "$name" ]] || fail "多余参数:$1"; name="$1"; shift ;;
  esac
done
[[ -n "$name" ]] || fail "用法:bash .agents/skills/worktree-pr/scripts/close-worktree.sh <树名> [--pr-title T] [--pr-body B] [--base <基分支>]"
[[ "$name" == studybuddy-wt-* ]] || name="studybuddy-wt-$name"
wt_path="../$name"

# 步骤 1 前置检查
git worktree list --porcelain | grep -qE "^worktree .*/${name}$" || fail "工作树不存在:$name(文档树须用全称 studybuddy-wt-docs-*)"
git -C "$wt_path" diff --quiet && git -C "$wt_path" diff --cached --quiet \
  || fail "树内存在未提交变更:$name"
gh auth status >/dev/null 2>&1 || fail "gh 未登录或不可用"
branch=$(git -C "$wt_path" branch --show-current)
[[ -n "$branch" ]] || fail "工作树不在任何分支上(分离 HEAD)"

task_id=$(printf '%s' "$branch" | sed -nE 's#^[^/]+/([A-Z]+-[0-9]+)(-.*)?$#\1#p')

record_line=""
if [[ -f .worktree-ports ]]; then
  record_line=$(awk -F'\t' -v n="$name" '$1==n' .worktree-ports | head -1)
fi
if [[ -n "$base_override" ]]; then
  base="$base_override"
else
  base=$(printf '%s' "$record_line" | cut -f6)
  [[ -n "$base" ]] || base="master"
fi

echo "收束对象:$name(分支 $branch,基分支 $base,任务 ${task_id:-无编号})"

task_state=""
if [[ -n "$task_id" ]]; then
  task_state=$(node scripts/taskview/query.mjs status "$task_id" 2>/dev/null | tail -1) \
    || fail "TaskView 状态查询失败(确认 SSH 隧道与 token 配置):$task_id"
  case "$task_state" in
    missing) fail "TaskView 无 $task_id 在册记录(先按 worktree-create 登记)" ;;
    exited) fail "任务 $task_id 已 exited,无需收束" ;;
    pending|admitted) echo "  [PASS] TaskView 任务在册($task_id,状态 $task_state)" ;;
    *) fail "TaskView 状态异常:$task_state" ;;
  esac
else
  echo "  [SKIP] TaskView 核对(无编号分支)"
fi

# 步骤 2 本地预检
if ! (cd "$wt_path" && bash "$SCRIPT_DIR/pre-pr-check.sh" --base "$base"); then
  fail "本地预检未过,先修复后再收束"
fi

# 步骤 3 推送并创建/复用 PR
if ! git -C "$wt_path" push -u origin "$branch" >/dev/null 2>&1; then
  fail "分支推送失败:$branch"
fi
pr=$(gh pr list --head "$branch" --json number -q '.[0].number' 2>/dev/null | head -1)
if [[ -z "$pr" || "$pr" == "null" ]]; then
  title="${pr_title:-$(git -C "$wt_path" log -1 --format=%s)}"
  if [[ -z "$pr_body" ]]; then
    stat_tail=$(git -C "$wt_path" diff --stat "origin/$base...HEAD" | tail -1)
    pr_body=$(printf '改动范围：%s\n测试情况：pre-pr-check 本地预检通过' "$stat_tail")
  fi
  (cd "$wt_path" && gh pr create --base "$base" --head "$branch" --title "$title" --body "$pr_body" >/dev/null) || fail "PR 创建失败"
  pr=$(gh pr list --head "$branch" --json number -q '.[0].number' 2>/dev/null | head -1)
  [[ -n "$pr" && "$pr" != "null" ]] || fail "PR 创建后未查到 PR 编号:$branch"
  echo "已创建 PR #$pr"
else
  echo "复用既有 PR #$pr"
fi

# 步骤 4 等 CI 收口(红绿以输出末行 WATCH_RESULT=green|red 为准)
watch_out=$(bash "$SCRIPT_DIR/watch-pr.sh" "$pr" 2>&1)
tail -n 20 <<<"$watch_out" | sed 's/^/  /'
watch_result=$(grep -oE 'WATCH_RESULT=(green|red)' <<<"$watch_out" | tail -1)
if [[ "$watch_result" != "WATCH_RESULT=green" ]]; then
  echo "CI 存在失败项,失败日志窄摄取摘要:"
  failed_job=$(grep -E '\bfail\b' <<<"$watch_out" | head -1 | grep -oE '/job/[0-9]+' | grep -oE '[0-9]+')
  if [[ -n "$failed_job" ]]; then
    gh run view --job "$failed_job" --log-failed 2>/dev/null \
      | grep -E '\[warn\]|AssertionError|FAIL \|Tests  |error TS|\[Survived\]|\[NoCoverage\]|mutation score|ELIFECYCLE|Errors  ' \
      | head -20 || true
  fi
  fail "CI 未通过(PR #$pr):按 worktree-pr 步骤 4 错误对照表处置"
fi
echo "  [PASS] CI 全绿(PR #$pr)"

if [[ -n "$task_id" ]]; then
  if [[ "$task_state" == "pending" ]]; then
    head_sha=$(gh pr view "$pr" --json headRefOid -q .headRefOid 2>/dev/null || true)
    admit_args=(admit "$task_id" --evidence "PR #$pr CI green")
    [[ -n "$head_sha" ]] && admit_args+=(--commit-sha "$head_sha")
    if admit_out=$(node scripts/taskview/transition.mjs "${admit_args[@]}" 2>&1); then
      echo "  [PASS] TaskView 准入登记($task_id admitted)"
    else
      fail "TaskView 准入登记失败($task_id):$(tail -n 1 <<<"$admit_out")"
    fi
  else
    echo "  [PASS] TaskView 已准入($task_id admitted)"
  fi
fi

# 步骤 5 合并授权门(外发动作,必须开发者单独确认,不并入其他确认)
echo "PR #$pr CI 全绿;合并授权门:等待开发者单独确认合并后,执行 merge-worktree.sh $name"
echo "CLOSE_RESULT=awaiting_merge_authorization"
exit 0
