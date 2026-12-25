#!/usr/bin/env bash
# 收口自检包(SKILL-8 波 1 产出):一键跑 format:check → lint → type-check → test:mutation(变更域窄口径) → kill-set 证书。
# 一行结论 + 红项定位,关键汇报 ≤10 行;全绿才可声明「实现收口全绿」(硬门,见 plan_and_implement step-3)。
# 不依赖本地基础设施(不含接口/e2e 轨,该两轨维持 CI 承载)。
# 用法:bash .agents/skills/plan_and_implement/scripts/pre-close-check.sh [--force-mutation]   (--force-mutation 全量重建增量文件)
# 可选环境变量 TDD_ECON_BASELINE=<baseline killset.json>：kill set 回退即拒绝(退出码 1)。
# Stryker 只看 vitest 单测轨;FIX-15:默认按 CI PR 同款变更域窄口径(--mutate 变更的 src/feature 文件)+ --incremental
# (增量文件 apps/web/reports/stryker-incremental.json 仅作加速缓存,缺失/过期不阻塞,冷跑变更域即可)+ dryRun 超时 15 分钟。
# FIX-3:diff 无 src/feature 变更时跳过 mutation(输出 SKIP);树内无增量基线时自主树借位(可选加速)。
set -u
cd "$(dirname "$0")/.." || exit 1

tmp=$(mktemp -d)
failed=()
lines=0
max_lines=10

emit() { # 预算内输出,超 10 行关键汇报即静默裁剪
  if (( lines < max_lines )); then echo "$1"; lines=$((lines + 1)); fi
}

run() { # run <pnpm-script> [args...]
  local name="$1"
  shift
  local log="$tmp/$name.log"
  local rc
  # FIX-2:禁用「--」分隔转发——pnpm 会把分隔符原样转发给 script,commander
  # 类 CLI 将「--」之后的参数当位置参数(tsc 收孤立 -- 报 TS5023;Stryker 收
  # --incremental 被当 configFile 报 ConfigReaderError)。参数直接透传。
  pnpm --reporter=silent run "$name" "$@" >"$log" 2>&1
  rc=$?
  if (( rc == 0 )); then
    emit "PASS $name"
  else
    failed+=("$name")
    emit "FAIL $name(日志:$log)"
    grep -nE "error|Error|FAIL|✕|×" "$log" | head -2 | cut -c1-160 | while IFS= read -r l; do emit "  $l"; done
  fi
}

# FIX-2:落实现头部声明的 --force-mutation(Stryker --force 重建增量文件)。
mutation_args=(--incremental --dryRunTimeoutMinutes 15)
if [[ "${1:-}" == "--force-mutation" ]]; then
  mutation_args+=(--force)
fi

run format:check
run lint
run type-check

# FIX-15:默认按 CI PR 同款口径取 origin/master...HEAD 变更的 src/feature/**/*.ts(x) 作 --mutate;
# 无此类变更时跳过(--force-mutation 仍全量强制跑)。diff 基线不可用时退回配置全量(不跳,保收口硬门语义)。
skip_mutation=0
full_mutation=0
mutate_scope=""
if [[ "${1:-}" == "--force-mutation" ]]; then
  full_mutation=1
elif git rev-parse -q --verify origin/master >/dev/null 2>&1; then
  mutate_scope="$(git diff --name-only --diff-filter=d origin/master...HEAD -- apps/web/src/feature/ 2>/dev/null | grep -E '\.(ts|tsx)$' | tr '\n' ',' | sed 's/,$//' || true)"
  if [[ -z "$mutate_scope" ]]; then
    skip_mutation=1
  fi
else
  full_mutation=1
fi

if (( skip_mutation == 0 )); then
  if (( full_mutation == 0 )); then
    mutation_args+=(--mutate "$mutate_scope")
  fi
  # FIX-3-B:树内无增量基线时从主树借位(本机件不入库,仅加速;缺失/过期冷跑变更域即可)。
  if [[ ! -f apps/web/reports/stryker-incremental.json && "${1:-}" != "--force-mutation" ]]; then
    main_root="$(dirname "$(git rev-parse --git-common-dir)")"
    if [[ -f "$main_root/apps/web/reports/stryker-incremental.json" ]]; then
      mkdir -p apps/web/reports
      cp "$main_root/apps/web/reports/stryker-incremental.json" apps/web/reports/stryker-incremental.json
      emit "mutation 增量缓存自主树借位(可选加速)"
    fi
  fi
  run test:mutation "${mutation_args[@]}"
  emit "mutation 摘要:$(grep -iE 'mutation score|Ran [0-9.]+ tests per mutant' "$tmp/test:mutation.log" | tail -1 | cut -c1-120)"
  if [[ " ${failed[*]} " != *" test:mutation "* && -f apps/web/reports/mutation/mutation.json ]]; then
    baseline_args=()
    if [[ -n "${TDD_ECON_BASELINE:-}" && -f "${TDD_ECON_BASELINE}" ]]; then
      baseline_args=(--baseline "${TDD_ECON_BASELINE}")
    fi
    econ_log="$tmp/tdd-econ-killset.log"
    node .agents/skills/plan_and_implement/scripts/tdd-econ-killset.mjs --report apps/web/reports/mutation/mutation.json --out apps/web/reports/mutation/killset.json "${baseline_args[@]}" >"$econ_log" 2>&1
    rc=$?
    if (( rc == 0 )); then
      emit "PASS tdd-econ-killset($(tail -1 "$econ_log" | cut -c1-120))"
    else
      failed+=("tdd-econ-killset")
      emit "FAIL tdd-econ-killset(日志:$econ_log)"
      grep -nE "REJECT|regress|error|Error" "$econ_log" | head -2 | cut -c1-160 | while IFS= read -r l; do emit "  $l"; done
    fi
  fi
else
  emit "SKIP test:mutation(无 src/feature 变更)"
fi

if [[ ${#failed[@]} -eq 0 ]]; then
  if (( skip_mutation == 1 )); then
    echo "收口自检:全绿(3/4,mutation 跳过:无 src/feature 变更)——可声明「实现收口全绿」"
  else
    echo "收口自检:全绿(5/5)——可声明「实现收口全绿」"
  fi
  exit 0
else
  echo "收口自检:红 ${#failed[@]} 项(${failed[*]})——禁止声明「实现收口全绿」,先修红项"
  exit 1
fi
