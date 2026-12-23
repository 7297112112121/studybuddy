#!/usr/bin/env bash
# merge-worktree.sh — worktree-pr 收束门禁后动作链(仅主树执行;须开发者单独确认合并授权后调用):
# PR 状态/CI 复核 → squash merge + MERGED 校验 → remove-worktree.sh -y(树回收/记录释放/双库删除/本地与远程分支删除)
# → 基分支拉齐(master fast-forward) → TaskView exited 登记 → 删除自检清单 PASS/FAIL 与收尾报告。
# 用法:
#   bash .agents/skills/worktree-pr/scripts/merge-worktree.sh <树名> [选项]
#   bash .agents/skills/worktree-pr/scripts/merge-worktree.sh studybuddy-wt-AXY-33
# 选项:
#   --base <基分支>    覆盖基分支(缺省回读 .worktree-ports 第 6 列;无记录行默认 master)
# 输出末行:CLOSE_RESULT=done | failed
# 退出码:0=done;1=failed
set -uo pipefail

fail() { echo "错误:$1" >&2; echo "CLOSE_RESULT=failed"; exit 1; }

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || fail "不在 git 仓库内"
cd "$toplevel"
common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || fail "不在 git 仓库内"
[[ "$common_dir" == ".git" ]] || fail "请在主工作树(主目录)执行本脚本"

name=""; base_override=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --base) [[ $# -ge 2 ]] || fail "--base 缺少参数"; base_override="$2"; shift 2 ;;
    -*) fail "未知选项:$1" ;;
    *) [[ -z "$name" ]] || fail "多余参数:$1"; name="$1"; shift ;;
  esac
done
[[ -n "$name" ]] || fail "用法:bash .agents/skills/worktree-pr/scripts/merge-worktree.sh <树名> [--base <基分支>]"
[[ "$name" == studybuddy-wt-* ]] || name="studybuddy-wt-$name"
wt_path="../$name"

# 步骤 5 前置检查(门禁后入口复核)
git worktree list --porcelain | grep -qE "^worktree .*/${name}$" || fail "工作树不存在:$name(半程失败请按步骤 2 手动恢复)"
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

echo "合并对象:$name(分支 $branch,基分支 $base,任务 ${task_id:-无编号})"

if [[ -n "$task_id" ]]; then
  task_state=$(node scripts/taskview/query.mjs status "$task_id" 2>/dev/null | tail -1) \
    || fail "TaskView 状态查询失败(确认 SSH 隧道与 token 配置):$task_id"
  case "$task_state" in
    missing) fail "TaskView 无 $task_id 在册记录(先按 worktree-create 登记)" ;;
    pending) fail "任务 $task_id 尚未准入:先执行 close-worktree.sh 或手动 node scripts/taskview/transition.mjs admit $task_id" ;;
    admitted) echo "  [PASS] TaskView 任务在册($task_id admitted)" ;;
    exited) fail "任务 $task_id 已 exited,无需收束" ;;
    *) fail "TaskView 状态异常:$task_state" ;;
  esac
else
  echo "  [SKIP] TaskView 核对(无编号分支)"
fi

pr=$(gh pr list --head "$branch" --json number -q '.[0].number' 2>/dev/null | head -1)
[[ -n "$pr" && "$pr" != "null" ]] || fail "未找到分支对应 PR:$branch(先执行 close-worktree.sh 门禁前步骤)"
pr_state=$(gh pr view "$pr" --json state -q .state 2>/dev/null)
if [[ "$pr_state" == "OPEN" ]]; then
  watch_out=$(bash "$SCRIPT_DIR/watch-pr.sh" "$pr" 2>&1)
  watch_result=$(grep -oE 'WATCH_RESULT=(green|red)' <<<"$watch_out" | tail -1)
  if [[ "$watch_result" != "WATCH_RESULT=green" ]]; then
    tail -n 20 <<<"$watch_out" | sed 's/^/  /'
    fail "PR #$pr CI 非全绿,中止合并"
  fi
  echo "  [PASS] PR #$pr CI 全绿"
fi

# 步骤 6 squash merge + MERGED 校验
if [[ "$pr_state" == "MERGED" ]]; then
  echo "  [PASS] PR #$pr 已为 MERGED,跳过合并继续回收"
elif [[ "$pr_state" == "OPEN" ]]; then
  pr_title_now=$(gh pr view "$pr" --json title -q .title 2>/dev/null)
  pr_body_now=$(gh pr view "$pr" --json body -q .body 2>/dev/null)
  gh pr merge "$pr" --squash --subject "$pr_title_now (#$pr)" --body "$pr_body_now" >/dev/null \
    || fail "squash merge 失败(PR #$pr)"
  state=$(gh pr view "$pr" --json state -q .state 2>/dev/null)
  [[ "$state" == "MERGED" ]] || fail "PR #$pr 状态非 MERGED:$state"
  echo "  [PASS] PR #$pr 已 squash merge(state=$state)"
else
  fail "PR #$pr 状态异常:$pr_state"
fi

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

# 步骤 8 TaskView 准出登记(本地脚本调用,不依赖 GitHub Actions)
exited_ok=0
if [[ -n "$task_id" ]]; then
  merge_sha=$(git rev-parse "origin/$base" 2>/dev/null || git rev-parse "$base" 2>/dev/null || true)
  exit_args=(exit "$task_id" --evidence "PR #$pr squash merge")
  [[ -n "$merge_sha" ]] && exit_args+=(--commit-sha "$merge_sha")
  if exit_out=$(node scripts/taskview/transition.mjs "${exit_args[@]}" 2>&1); then
    exit_state=$(node scripts/taskview/query.mjs status "$task_id" 2>/dev/null | tail -1 || true)
    [[ "$exit_state" == "exited" ]] && exited_ok=1
  else
    echo "  警告:TaskView 准出登记失败:$(tail -n 1 <<<"$exit_out")" >&2
  fi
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
  if [[ $exited_ok -eq 1 ]]; then check_pass "TaskView exited($task_id)"; else check_fail "TaskView exited($task_id) 未登记:手动执行 node scripts/taskview/transition.mjs exit $task_id --commit-sha <sha>"; fi
else
  echo "  [SKIP] TaskView exited(无编号分支)"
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
echo "  TaskView 准出:$([[ -n "$task_id" ]] && { [[ $exited_ok -eq 1 ]] && echo "$task_id exited" || echo "$task_id exited 缺失"; } || echo "无编号不适用")"
echo "  可准入队列(query.mjs ready):"
node scripts/taskview/query.mjs ready 2>/dev/null | sed 's/^/    /' || true

if [[ $sc_fail -gt 0 ]]; then
  echo "自检结果:$sc_fail 项失败"
  echo "CLOSE_RESULT=failed"
  exit 1
fi
echo "自检全过"
echo "CLOSE_RESULT=done"
