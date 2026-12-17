# SKILL-8 任务书:开发链路 token 经济与依赖真源迁移

## 定位

承接 AXY-44/45 收束会话两梯队裁决的第二梯队收口:把收束段重复 CI 往返的根因收进硬门、把依赖真源从主窗口记忆/index.md 迁入 ai-state 事件流、把双窗口协同改为「一任务一窗口全生命周期 + 交接块」。全部改动基于 SKILL-7(#226)之后的技能版本。

## 波次

### 波 1|收口自检包(P0,砍 CI 往返)

- 新脚本 `scripts/pre-close-check.sh`:一键跑 `format:check → lint → type-check → test:mutation(增量口径)`,输出一行结论 + 红项定位;
- `plan_and_implement` 收口门改造:未跑自检包且全绿,不得声明「实现收口全绿」(硬门,非建议);
- lint-staged 管线统一:先 prettier 后 eslint --fix,收敛一致再放行提交(AXY-45 de72caa 教训晋级)。

### 波 2|教训晋级(P0,防 46/47 重蹈)

- `plan_and_implement` 收口清单加两条:Stryker 本地增量 ≥70 为收口硬门(禁放宽阈值/禁改源码迁就);改 `src/config/routes.ts` 必同步 `tests/unit/config/api-routes.test.ts` 与 `routes.test.ts`;
- `.agents/rules/e2e测试纪律.md` 加一条:批内造数断言必须顺序无关,按业务键定位(AXY-45 旅程翻转教训晋级)。

### 波 3|ai-state 依赖真源(P1,退役 index 依赖列与主窗口记忆)

- 新事件类型 `deps_declared`(append-only last-wins,不改 ADR-0045 十字段契约):`ai-state-register.yml` 加可选输入 `depends_on`(逗号分隔 TYPE-N);
- `replay.mjs ready` 新命令:重放状态 + deps 图,输出可准入队列(含阻塞原因);
- 存量补登:46(deps: 44)、47(deps: 45),先合 master 后登记;
- 消费点改造:`docs/dev/ai-state.md` 事件类型表与 ready 命令、worktree-create step-1/2 启动门改用 `replay.mjs ready`、product_story 依赖真源声明改写、worktree-pr step-7 收尾输出新可准入清单。

### 波 4|交接块与窗口裁决(P2,退役主协调窗口)

- worktree-pr step-7 加「生成交接块」:按任务号落盘固定目录(`handoff/<TASK-ID>.md`:下一任务入口/开放挂账/晋级教训指针),禁 `latest.md` 单文件防并行覆盖;
- worktree-create 与 worktree-pr「主树会话」重定义为「当前在主树目录执行的会话」,加执行窗口裁决门(判据四问:交互轮次/上下文增量/持续时长/任务性质,短程默认本会话执行并声明);
- `new-worktree.sh` 加 mkdir 原子锁,防并行建树竞态。

### 波 5|随行(结构压缩)

- product_proposal 模板改两段式:决策表主文(目标 ≤1k token)+ 理由附录按编号取;
- HANDOFF 交接摘要最小 schema 四节(树信息/AC/挂起/教训指针),上游契约只留指针不复述;
- 原 check-gate.sh 设想取消,由 `replay.mjs ready` 吸收。

## 验收标准

1. 属主窗口收口前跑 `pre-close-check.sh` 一行可判定收口状态;plan_and_implement 收口声明引用它;
2. `replay.mjs ready` 对当前流输出正确(46/47 均可准入,无 deps 时退化为 pending 清单);
3. 依赖真源唯一:product_story/worktree-create 不再读 index.md 依赖列做核对;
4. 两技能基于 SKILL-7 后版本改造,`node scripts/ai-state/self-check.mjs` 通过;
5. 全程登记先查后做,deps_declared 经 workflow 登记,事件文件零手改;
6. pre-close-check 与 diagnose 类脚本输出 ≤10 行关键汇报。

## 范围外

- diagnose-ci.sh(签名归类脚本)挂账不进本期,观察波 1 效果后按需立项;
- 收口自检包不含 e2e/接口轨(等价 CI 全跑,本地代价过高,维持 CI 承载);
- proposal 已有故事的存量文档不回溯改版。

## 教训指针(来自 AXY-44/45 收束会话,波 1/2 的证据)

- Stryker 只看 vitest 单测轨,接口轨/e2e 不计入;AXY-44 53.73→75.57、AXY-45 59.35→83.98 均靠补单测;
- AXY-45 E2E 红:批内造数 createdAt 同值 + uuid 兜底序随机致题型翻转,旅程改按题干导航定位(顺序无关)后转绿;
- lint-staged 的 eslint --fix 与 prettier 排版出入致 format 回归两轮(de72caa):提交流程先 prettier 后 eslint --fix 收敛一致再提交;
- 锁定测试:API_ROUTES/ROUTES 改动必同步两个静态锁定测试(AXY-44 e94cd90)。
