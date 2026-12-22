#!/usr/bin/env bash
# close-worktree.sh — worktree-pr 收束动作链(仅主树执行):
# 前置检查 → 本地预检(pre-pr-check.sh) → 推送/创建或复用 PR → watch-pr.sh 等 CI → 合并授权门(--yes-merge)
# → squash merge + MERGED 校验 → remove-worktree.sh -y(树回收/记录释放/双库删除/本地与远程分支删除)
# → 基分支拉齐(master fast-forward) → exited 准出轮询 → 删除自检清单 PASS/FAIL 与收尾报告。
# 用法:
#   bash .agents/skills/worktree-pr/scripts/close-worktree.sh <树名> [选项]
#   bash .agents/skills/worktree-pr/scripts/close-worktree.sh studybuddy-wt-AXY-33
#   bash .agents/skills/worktree-pr/scripts/close-worktree.sh studybuddy-wt-AXY-33 --yes-merge --skip-precheck
# 选项:
#   --pr-title <标题>  PR 标题(缺省取树内最新提交 subject)
#   --pr-body <正文>   PR 正文(缺省自动生成:改动范围+测试情况)
#   --yes-merge        已获开发者合并授权:执行 squash merge 与后续收束(缺省停在合并授权门)
#   --skip-precheck    跳过 pre-pr-check.sh(在授权门后重跑时使用)
#   --base <基分支>    覆盖基分支(缺省回读 .worktree-ports 第 6 列;无记录行默认 master)
# 输出末行:CLOSE_RESULT=awaiting_merge_authorization | done | failed
# 退出码:0=awaiting_merge_authorization 或 done;1=failed
set -uo pipefail

fail() { echo "错误:$1" >&2; echo "CLOSE_RESULT=failed"; exit 1; }

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || fail "不在 git 仓库内"
cd "$toplevel"
common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || fail "不在 git 仓库内"
[[ "$common_dir" == ".git" ]] || fail "请在主工作树(主目录)执行本脚本"

name=""; pr_title=""; pr_body=""; yes_merge=0; skip_precheck=0; base_override=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --pr-title) [[ $# -ge 2 ]] || fail "--pr-title 缺少参数"; pr_title="$2"; shift 2 ;;
    --pr-body) [[ $# -ge 2 ]] || fail "--pr-body 缺少参数"; pr_body="$2"; shift 2 ;;
    --yes-merge) yes_merge=1; shift ;;
    --skip-precheck) skip_precheck=1; shift ;;
    --base) [[ $# -ge 2 ]] || fail "--base 缺少参数"; base_override="$2"; shift 2 ;;
    -*) fail "未知选项:$1" ;;
    *) [[ -z "$name" ]] || fail "多余参数:$1"; name="$1"; shift ;;
  esac
done
[[ -n "$name" ]] || fail "用法:bash .agents/skills/worktree-pr/scripts/close-worktree.sh <树名> [--pr-title T] [--pr-body B] [--yes-merge] [--skip-precheck] [--base <基分支>]"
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
w_num=$(printf '%s' "$record_line" | cut -f4)
if [[ -n "$base_override" ]]; then
  base="$base_override"
else
  base=$(printf '%s' "$record_line" | cut -f6)
  [[ -n "$base" ]] || base="master"
fi

echo "收束对象:$name(分支 $branch,基分支 $base,任务 ${task_id:-无编号})"

if [[ -n "$task_id" ]]; then
  trace_out=$(node scripts/ai-state/replay.mjs trace "$task_id" 2>&1 || true)
  if ! grep -q '"task_id"' <<<"$trace_out"; then
    fail "事件流无 $task_id 在册记录(先按 worktree-create 补登记)"
  fi
  if grep -q '"type":"exited"' <<<"$trace_out"; then
    fail "任务 $task_id 已 exited,无需收束"
  fi
  echo "  [PASS] 事件流任务在册($task_id 且未准出)"
else
  echo "  [SKIP] 事件流核对(无编号分支)"
fi

# 步骤 2 本地预检
if [[ $skip_precheck -eq 0 ]]; then
  if ! (cd "$wt_path" && bash "$SCRIPT_DIR/pre-pr-check.sh" --base "$base"); then
    fail "本地预检未过,先修复后再收束"
  fi
else
  echo "  [SKIP] 本地预检(--skip-precheck)"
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

# 步骤 5 合并授权门(外发动作,必须开发者单独确认,不并入其他确认)
if [[ $yes_merge -eq 0 ]]; then
  echo "PR #$pr CI 全绿;合并授权门:等待开发者单独确认合并后,以 --yes-merge 重跑(可加 --skip-precheck)"
  echo "CLOSE_RESULT=awaiting_merge_authorization"
  exit 0
fi

# 步骤 6 squash merge + MERGED 校验
pr_title_now=$(gh pr view "$pr" --json title -q .title 2>/dev/null)
pr_body_now=$(gh pr view "$pr" --json body -q .body 2>/dev/null)
gh pr merge "$pr" --squash --subject "$pr_title_now (#$pr)" --body "$pr_body_now" >/dev/null \
  || fail "squash merge 失败(PR #$pr)"
state=$(gh pr view "$pr" --json state -q .state 2>/dev/null)
[[ "$state" == "MERGED" ]] || fail "PR #$pr 状态非 MERGED:$state"
echo "  [PASS] PR #$pr 已 squash merge(state=$state)"

# 步骤 7 回收:remove-worktree.sh -y(树移除/记录释放/双库删除/本地与远程分支删除)
remove_out=$(bash "$SCRIPT_DIR/remove-worktree.sh" "$name" -y 2>&1)
rc=$?
tail -n 5 <<<"$remove_out" | sed 's/^/  /'
[[ $rc -eq 0 ]] || fail "remove-worktree.sh 回收失败:$name"

# 基分支拉齐(主树 master 上 fast-forward;非 master 仅拉齐远端引用)
git fetch origin "$base" >/dev/null 2>&1 || echo "警告:fetch origin $base 失败" >&2
base_synced=1
if [[ "$base" == "master" ]]; then
  cur=$(git rev-parse --abbrev-ref HEAD)
  if [[ "$cur" == "master" ]]; then
    git merge --ff-only origin/master >/dev/null 2>&1 || { echo "警告:主树 master 拉齐失败(工作区有未提交改动?)" >&2; base_synced=0; }
  fi
  if [[ "$(git rev-parse master)" != "$(git rev-parse origin/master)" ]]; then base_synced=0; fi
fi

# 步骤 8 准出核对(ai-state-exit 自动追加 exited,轮询至多 180s)
exited_ok=0
if [[ -n "$task_id" ]]; then
  deadline=$(( $(date +%s) + 180 ))
  while (( $(date +%s) < deadline )); do
    if node scripts/ai-state/replay.mjs trace "$task_id" 2>/dev/null | grep -q '"type":"exited"'; then
      exited_ok=1
      break
    fi
    sleep 5
  done
fi

# 步骤 9 删除自检清单逐项校验与收尾报告
echo "删除自检:"
sc_fail=0
check_pass() { echo "  [PASS] $1"; }
check_fail() { echo "  [FAIL] $1"; sc_fail=$((sc_fail+1)); }

if git worktree list --porcelain | grep -qE "^worktree .*/${name}$"; then check_fail "工作树仍存在:$name"; else check_pass "工作树已回收"; fi
if [[ -f .worktree-ports ]] && awk -F'\t' -v n="$name" '$1==n' .worktree-ports | grep -q .; then check_fail ".worktree-ports 仍有本行"; else check_pass ".worktree-ports 已释放"; fi
if [[ -n "$(git branch --list "$branch")" ]]; then check_fail "本地分支仍存在:$branch"; else check_pass "本地分支已删"; fi
if git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then check_fail "远程分支仍存在:$branch"; else check_pass "远程分支已删"; fi
if [[ -n "$w_num" ]]; then
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx studybuddy-postgres; then
    if docker exec studybuddy-postgres psql -U studybuddy -tAc "SELECT 1 FROM pg_database WHERE datname='studybuddy_w$w_num'" 2>/dev/null | grep -q 1; then
      check_fail "业务库 studybuddy_w$w_num 未删"
    elif docker exec studybuddy-postgres psql -U studybuddy -tAc "SELECT 1 FROM pg_database WHERE datname='studybuddy_agent_w$w_num'" 2>/dev/null | grep -q 1; then
      check_fail "框架库 studybuddy_agent_w$w_num 未删"
    else
      check_pass "双库已删(studybuddy_w$w_num / studybuddy_agent_w$w_num)"
    fi
  else
    echo "  [SKIP] 双库删除校验(postgres 容器不可用)"
  fi
else
  echo "  [SKIP] 双库校验(无库名编号:docs 树或非业务树)"
fi
if [[ "$base" == "master" ]]; then
  if [[ "$base_synced" -eq 1 && "$(git rev-parse master)" == "$(git rev-parse origin/master)" ]]; then
    check_pass "master 与 origin/master 拉齐"
  else
    check_fail "master 未与 origin/master 拉齐"
  fi
else
  check_pass "基分支 $base 远端引用已 fetch"
fi
if git log -1 --format=%s | grep -qE "\(#$pr\)$"; then check_pass "主树 HEAD 为 squash 提交且带 (#$pr) 后缀"; else check_fail "主树 HEAD 非 (#$pr) 提交"; fi
if [[ -n "$task_id" ]]; then
  if [[ $exited_ok -eq 1 ]]; then check_pass "事件流 exited($task_id)"; else check_fail "事件流 exited($task_id) 未追加:排查 gh run list --workflow=ai-state-exit.yml 并重跑,禁手改事件文件"; fi
else
  echo "  [SKIP] 事件流 exited(无编号分支)"
fi

echo "收尾报告:"
echo "  PR:$(gh pr view "$pr" --json url -q .url 2>/dev/null || echo "PR #$pr")"
echo "  squash 提交:$(git log -1 --format='%h %s')"
echo "  已删分支:$branch(本地+远程)"
if [[ -n "$w_num" ]]; then echo "  已删库:studybuddy_w$w_num / studybuddy_agent_w$w_num"; else echo "  已删库:无(docs 树/无库名编号)"; fi
if [[ "$base" == "master" ]]; then
  echo "  基分支 master HEAD:$(git rev-parse --short master)"
else
  echo "  基分支 $base 远端 HEAD:$(git rev-parse --short "origin/$base" 2>/dev/null || echo unknown)"
fi
echo "  事件流准出:$([[ -n "$task_id" ]] && { [[ $exited_ok -eq 1 ]] && echo "$task_id exited" || echo "$task_id exited 缺失"; } || echo "无编号不适用")"
echo "  可准入队列(replay.mjs ready):"
node scripts/ai-state/replay.mjs ready 2>/dev/null | sed 's/^/    /' || true

if [[ $sc_fail -gt 0 ]]; then
  echo "自检结果:$sc_fail 项失败"
  echo "CLOSE_RESULT=failed"
  exit 1
fi
echo "自检全过"
echo "CLOSE_RESULT=done"
