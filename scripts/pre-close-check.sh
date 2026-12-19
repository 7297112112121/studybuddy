#!/usr/bin/env bash
# 收口自检包(SKILL-8 波 1 产出):一键跑 format:check → lint → type-check → test:mutation(增量) → kill-set 证书。
# 一行结论 + 红项定位,关键汇报 ≤10 行;全绿才可声明「实现收口全绿」(硬门,见 plan_and_implement step-3)。
# 不依赖本地基础设施(不含接口/e2e 轨,该两轨维持 CI 承载)。
# 用法:bash scripts/pre-close-check.sh [--force-mutation]   (--force-mutation 全量重建增量文件)
# 可选环境变量 TDD_ECON_BASELINE=<baseline killset.json>：kill set 回退即拒绝(退出码 1)。
# Stryker 只看 vitest 单测轨;增量口径:--incremental(默认文件 reports/stryker-incremental.json,首跑无文件即全量)。
# FIX-3:diff 无 src/ 变更时跳过 mutation(输出 SKIP);树内无增量基线时自主树借位后跑(省新树全量)。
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
mutation_args=(--incremental)
if [[ "${1:-}" == "--force-mutation" ]]; then
  mutation_args+=(--force)
fi

run format:check
run lint
run type-check

# FIX-3-A:无 src 变更跳过 mutation(mutate 范围 src/feature/**,docs/skill/rules 类 diff 对结果零影响);
# --force-mutation 仍强制跑。diff 基线不可用时按有变更处理(不跳,保收口硬门语义)。
skip_mutation=0
if git rev-parse -q --verify origin/master >/dev/null 2>&1 \
  && ! git diff --name-only origin/master...HEAD 2>/dev/null | grep -qE '^src/' \
  && [[ "${1:-}" != "--force-mutation" ]]; then
  skip_mutation=1
fi

if (( skip_mutation == 0 )); then
  # FIX-3-B:树内无增量基线时从主树借位(本机件不入库,新树首跑无文件即全量)。
  if [[ ! -f reports/stryker-incremental.json && "${1:-}" != "--force-mutation" ]]; then
    main_root="$(dirname "$(git rev-parse --git-common-dir)")"
    if [[ -f "$main_root/reports/stryker-incremental.json" ]]; then
      mkdir -p reports
      cp "$main_root/reports/stryker-incremental.json" reports/stryker-incremental.json
      emit "mutation 基线自主树借位(增量复用)"
    fi
  fi
  run test:mutation "${mutation_args[@]}"
  emit "mutation 摘要:$(grep -iE 'mutation score|Ran [0-9.]+ tests per mutant' "$tmp/test:mutation.log" | tail -1 | cut -c1-120)"
  if [[ " ${failed[*]} " != *" test:mutation "* && -f reports/mutation/mutation.json ]]; then
    baseline_args=()
    if [[ -n "${TDD_ECON_BASELINE:-}" && -f "${TDD_ECON_BASELINE}" ]]; then
      baseline_args=(--baseline "${TDD_ECON_BASELINE}")
    fi
    econ_log="$tmp/tdd-econ-killset.log"
    node scripts/tdd-econ-killset.mjs --report reports/mutation/mutation.json --out reports/mutation/killset.json "${baseline_args[@]}" >"$econ_log" 2>&1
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
  emit "SKIP test:mutation(无 src 变更)"
fi

if [[ ${#failed[@]} -eq 0 ]]; then
  if (( skip_mutation == 1 )); then
    echo "收口自检:全绿(3/4,mutation 跳过:无 src 变更)——可声明「实现收口全绿」"
  else
    echo "收口自检:全绿(5/5)——可声明「实现收口全绿」"
  fi
  exit 0
else
  echo "收口自检:红 ${#failed[@]} 项(${failed[*]})——禁止声明「实现收口全绿」,先修红项"
  exit 1
fi
