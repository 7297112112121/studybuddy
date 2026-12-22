#!/usr/bin/env bash
# pre-pr-check.sh — worktree-pr 推送前本地预检(按 diff 分类触发,收束段本地预检标准入口)。
# 在目标工作树内执行(自动取当前 git toplevel);退出码 0=全过,1=存在失败项;末行 PRE_PR_RESULT=PASS|FAIL。
# 用法:
#   bash .agents/skills/worktree-pr/scripts/pre-pr-check.sh [--base <基分支>] [--skip-mutation]
# 预检项(触发依据 git diff origin/<基分支>...HEAD):
#   1. 格式: ts/tsx 变更 → npx prettier --check(红则提示 prettier --write)
#   2. 锁定测试:触碰 src/config/routes.ts → 跑 tests/unit/config/api-routes.test.ts 与 routes.test.ts 两份
#   3. 类型检查:新增/修改测试文件 → npx tsc --noEmit
#   4. Stryker 预跑:feat/refactor 分支且 src 新增行>=200 或变更 src 文件>=5 → pnpm test:mutation(--skip-mutation 跳过)
#   5. 覆盖率分母:触碰既有 src 文件 → 列对应单测候选(提示不阻断)
#   6. 生产构建:触碰 feature barrel(src/features/*/index.ts)或新增含 'use client' 文件 → pnpm build
#   7. 判绿口径:测试/构建输出含非零 Errors 或 Unhandled → 判失败(退出码 0 也不放行)
set -uo pipefail

die() { echo "错误:$1" >&2; echo "PRE_PR_RESULT=FAIL"; exit 1; }

toplevel=$(git rev-parse --show-toplevel 2>/dev/null) || die "不在 git 仓库内"
cd "$toplevel"

base="master"
skip_mutation=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --base) [[ $# -ge 2 ]] || die "--base 缺少参数"; base="$2"; shift 2 ;;
    --skip-mutation) skip_mutation=1; shift ;;
    *) die "未知参数:$1(支持 --base <基分支> --skip-mutation)" ;;
  esac
done

base_ref="origin/$base"
if ! git fetch origin "$base" >/dev/null 2>&1; then
  echo "提示:无法 fetch origin $base,使用本地引用比对"
fi
git rev-parse --verify --quiet "$base_ref^{commit}" >/dev/null || base_ref="$base"
git rev-parse --verify --quiet "$base_ref^{commit}" >/dev/null || die "基分支引用不存在:$base_ref"

changed=$(git diff --name-only "$base_ref...HEAD" || true)
added=$(git diff --name-only --diff-filter=A "$base_ref...HEAD" || true)
modified_tests=$(git diff --name-only --diff-filter=AM "$base_ref...HEAD" -- tests/ || true)

fail_count=0
pass() { echo "  [PASS] $1"; }
fail() { echo "  [FAIL] $1"; fail_count=$((fail_count+1)); }
skip() { echo "  [SKIP] $1"; }
info() { echo "  [INFO] $1"; }

# 判绿口径:输出含非零 Errors 行或 Unhandled → 不放行
no_errors_in() {
  ! grep -qE 'Errors[[:space:]]+[1-9]|Unhandled (Rejection|Errors?)' <<<"$1"
}

# Stryker 失败日志窄过滤:按类别限行,保留行号与根因片段
print_stryker_digest() {
  local log="$1"
  local remaining=30 shown=0
  local shown_line_numbers=" "
  emit_matches() {
    local pattern="$1" limit="$2" count=0 line line_number
    while IFS= read -r line; do
      (( remaining > 0 && count < limit )) || break
      line_number="${line%%:*}"
      if [[ "$shown_line_numbers" == *" $line_number "* ]]; then continue; fi
      shown_line_numbers+="$line_number "
      printf '      %s\n' "$(printf '%s' "$line" | cut -c1-240)"
      count=$((count + 1))
      shown=$((shown + 1))
      remaining=$((remaining - 1))
    done < <(grep -nE "$pattern" "$log" 2>/dev/null || true)
  }
  emit_matches 'Config[A-Za-z]*Error|There were failed tests in the initial test run|Test timed out in [0-9]+[[:space:]]?ms' 8
  emit_matches '^[[:space:]]*(FAIL[[:space:]]|❯|×|✕)|Failed Tests|AssertionError|TypeError|ReferenceError|SyntaxError|error TS[0-9]+|Error:' 10
  emit_matches '[Ff]inal mutation score|[Mm]utation score|break threshold|below.*threshold' 6
  emit_matches '\[Survived\]|\[NoCoverage\]' 8
  emit_matches 'ELIFECYCLE' 3
  if [[ $shown -eq 0 ]]; then
    echo "      (未匹配到已知失败模式,请查看完整日志)"
  fi
}

echo "pre-pr-check($(git rev-parse --abbrev-ref HEAD),基分支 $base_ref):"

# 1. 格式
ts_files=$(printf '%s\n' "$changed" | grep -E '\.(ts|tsx)$' || true)
if [[ -z "$ts_files" ]]; then
  skip "格式(prettier):无 ts/tsx 变更"
else
  out=$(printf '%s\n' "$ts_files" | xargs npx prettier --check 2>&1)
  if [[ $? -eq 0 ]]; then
    pass "格式(prettier --check)"
  else
    fail "格式:prettier --check 未过 → npx prettier --write <文件> 后重新提交"
    grep -E '\[warn\]' <<<"$out" | head -10 | sed 's/^/    /' || true
  fi
fi

# 2. 锁定测试双份
if printf '%s\n' "$changed" | grep -qx 'src/config/routes.ts'; then
  out=$(pnpm test tests/unit/config/api-routes.test.ts tests/unit/config/routes.test.ts 2>&1)
  rc=$?
  if [[ $rc -eq 0 ]] && no_errors_in "$out"; then
    pass "锁定测试(routes.ts 双份)"
  else
    fail "锁定测试未过或输出含 Errors/Unhandled(api-routes.test.ts 与 routes.test.ts 两份都要同步跑过)"
    tail -15 <<<"$out" | sed 's/^/    /'
  fi
else
  skip "锁定测试(未触碰 src/config/routes.ts)"
fi

# 3. 类型检查
if [[ -n "$modified_tests" ]]; then
  out=$(npx tsc --noEmit 2>&1)
  if [[ $? -eq 0 ]]; then
    pass "类型检查(npx tsc --noEmit)"
  else
    fail "类型检查:tsc --noEmit 报错(vitest 不报的测试桩断型由 CI 拦)"
    head -20 <<<"$out" | sed 's/^/    /'
  fi
else
  skip "类型检查(未新增/修改测试文件)"
fi

# 4. Stryker 预跑(大面积新增覆盖的 feat/refactor)
cur_branch=$(git rev-parse --abbrev-ref HEAD)
branch_type="${cur_branch%%/*}"
src_added_lines=$(git diff --numstat "$base_ref...HEAD" -- src/ | awk '{s+=$1} END{print s+0}')
src_changed_files=$(printf '%s\n' "$changed" | grep -cE '^src/' || true)
if [[ "$branch_type" == "feat" || "$branch_type" == "refactor" ]] \
  && { [[ "$src_added_lines" -ge 200 ]] || [[ "$src_changed_files" -ge 5 ]]; }; then
  if [[ $skip_mutation -eq 1 ]]; then
    skip "Stryker 预跑(--skip-mutation)"
  else
    mutation_log="$toplevel/reports/pre-pr-check-stryker.log"
    mkdir -p "$(dirname "$mutation_log")"
    pnpm test:mutation >"$mutation_log" 2>&1
    rc=$?
    if [[ $rc -eq 0 ]] && ! grep -qE 'Errors[[:space:]]+[1-9]|Unhandled (Rejection|Errors?)' "$mutation_log"; then
      pass "Stryker 预跑(pnpm test:mutation)"
    else
      fail "Stryker 预跑未过或破线 → 补强测试后再推,本地跑不动在 PR 正文登记后跳过"
      echo "    日志:$mutation_log"
      print_stryker_digest "$mutation_log"
    fi
  fi
else
  skip "Stryker 预跑(非 feat/refactor 或未达阈值:src 新增行>=200 或变更 src 文件>=5)"
fi

# 5. 覆盖率分母(提示型)
touched_src=$(git diff --name-only --diff-filter=M "$base_ref...HEAD" -- src/ | grep -vE '\.test\.' || true)
if [[ -n "$touched_src" ]]; then
  info "覆盖率分母:触碰既有 src 文件,确认对应单测靶面(收口前补靶或显式登记):"
  while IFS= read -r f; do
    [[ -z "$f" ]] && continue
    base_name=$(basename "$f")
    stem="${base_name%.*}"
    hit=$(grep -rlF "$stem" tests/ 2>/dev/null | head -1 || true)
    if [[ -n "$hit" ]]; then
      info "  $f → 单测候选:$hit"
    else
      info "  $f → 未找到同名测试引用(需人工确认)"
    fi
  done <<<"$touched_src"
else
  skip "覆盖率分母(未触碰既有 src 文件)"
fi

# 6. 生产构建
barrel_hits=$(printf '%s\n' "$changed" | grep -E '^src/features/[^/]+/index\.ts$' || true)
client_hit=""
while IFS= read -r f; do
  [[ -z "$f" ]] && continue
  case "$f" in *.ts|*.tsx) ;; *) continue ;; esac
  if git show "HEAD:$f" 2>/dev/null | grep -qE "^[\"']use client[\"']"; then
    client_hit="$f"
    break
  fi
done <<<"$added"
if [[ -n "$barrel_hits" || -n "$client_hit" ]]; then
  out=$(pnpm build 2>&1)
  if [[ $? -eq 0 ]]; then
    pass "生产构建(pnpm build)"
  else
    fail "生产构建失败(pnpm build;触碰 feature barrel 或新增客户端组件)"
    tail -20 <<<"$out" | sed 's/^/    /'
  fi
else
  skip "生产构建(未触碰 feature barrel 且无新增客户端组件)"
fi

# 7. 判绿口径提示(未本地跑的测试由 CI 承载,红时看 Errors 行)
info "判绿口径:测试输出除 Test Files/Tests 行外必看 Errors 行(unhandled error 使测试全过仍非零退出)"

echo "预检汇总:失败 $fail_count 项"
if [[ $fail_count -gt 0 ]]; then
  echo "PRE_PR_RESULT=FAIL"
  exit 1
fi
echo "PRE_PR_RESULT=PASS"
