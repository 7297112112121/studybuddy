# 步骤 3：收口验证(精准验证,杜绝重复)

- **前置说明**:波次内已保证单元 / 接口测试全绿,**收口阶段不再重复跑单体测试**;
- 前置条件:本地基础设施在跑(`pnpm dev:infra`,PG / Redis),`.env` 就位;AGENTS.md 禁全量测试——只跑**本特性范围**的测试,不跑全仓库套件;
- **输出收敛**:跑测试/预检命令一律经窄过滤收敛后进上下文(如 `pnpm test:endpoint ... 2>`npm run test:endpoint ... 2>&11 | grep -E "Tests|FAIL"`),禁止服务端日志(pino JSON 行)与通过用例详情整段回显;失败定位时才展开对应失败用例段(纪律见「接口测试纪律」运行输出收敛节);
- 重点执行联合联通性验证:
  - **集成测试**:跨模块调用的接口测试(`pnpm test:endpoint` 限定特性测试文件;端点直调 + 落库断言,真实 PG / Redis,globalSetup 自理迁移;纪律见「接口测试纪律」（`.agents/rules/接口测试纪律.md`）);
  - **E2E 测试**:本特性 e2e spec 全绿(Playwright 真实浏览器对生产构建跑,webServer 自动 build && start;纪律见「e2e测试纪律」（`.agents/rules/e2e测试纪律.md`）);
  - **dev 启动冒烟**:起开发服务器探本特性目标页,收集 console(终端与浏览器),零非预期错误才收口——生产构建 e2e 对 dev-only 校验类缺陷(如即时导航校验违规的段丢弃)静默无错,dev console 是唯一暴露面;前置三查(AXY-47 教训):①鉴权路由先经 UI `/register` 造号登录(sign-up API 是禁用端点);②插数连树内库 `studybuddy_w<N>`,先核对库名再写;③造数取值域对照 validation 枚举(契约切面会拦违规值);
  - **收口自检包(硬门)**:format:check → lint → type-check → Stryker 变更域窄口径经 `bash .agents/skills/plan_and_implement/scripts/pre-close-check.sh` 一键判定,一行结论**全绿才可声明「实现收口全绿」**——未跑或带红禁止收口声明,汇报必须引用该行结论(脚本关键汇报 ≤10 行,红项含日志定位;单测经 npm scripts 跑,勿直接 npx vitest——盘符大小写分裂全挂);Stryker 步自动按 `origin/master...HEAD` 变更的 `src/feature/**/*.{ts,tsx}` 传 `--mutate` 并将 dry-run 超时设为 15 分钟,`reports/stryker-incremental.json` 仅作可选加速缓存(缺失/过期冷跑变更域即可,无需从主树拷贝);
  - **Stryker 本地窄域预跑按 CI 口径(R-20,收口硬门)**:收口自检包已内建同口径窄域 `--mutate`;若单独复跑,推送前本地跑 `node scripts/run-stryker.mjs run --mutate <CI 同款 PR 触碰文件清单>`,分数 ≥70 再推(AXY-47 先例:CI 首轮 57.92 破线,窄域预跑 75.72 一次过);清单以 CI run 命令日志为唯一真源;禁全量口径(耗时被开发者两次叫停);低于 70 只准补单测拉分(AXY-44/45 先例,53.73→75.57、59.35→83.98),禁放宽 thresholds、禁改源码迁就突变;Stryker 只看 vitest 单测轨,接口 / e2e 绿不抵 mutation 红;
  - **测试经济证书(硬门)**:按 `.agents/skills/plan_and_implement/references/tdd-eval/protocol/RULES.md` 对变更范围跑 mutation 审计(`node .agents/skills/plan_and_implement/references/tdd-eval/tools/mutation-audit.mjs --workdir <workdir> --mutate <changed-src> --test-files <entry-tests> --out <killset.json>`),产出 per-test kill set 与 `unique_kills`;缩减/退出场景用 `node .agents/skills/plan_and_implement/references/tdd-eval/tools/compare-killset.mjs <baseline.json> <candidate.json>` 校验,kill set 回退即拒绝;证书附汇报;
  - **锁定测试同步**:改 `src/config/routes.ts` 必同步 `tests/unit/config/api-routes.test.ts` 与 `tests/unit/config/routes.test.ts` 两个静态锁定测试,漏一即收口红(AXY-44 e94cd90 教训)。
