# @studybuddy/ui

studybuddy 的 workspace UI 组件库包：设计 token 真源、实现与测试同置的组件、桶导出。

## 目录结构

```
studybuddyui/
├── package.json
├── tsconfig.json
├── vitest.config.mts
├── src/
│   ├── index.ts        # 桶导出（词汇机器清单）
│   ├── tokens/         # 设计 token 真源（@theme + CSS 变量）
│   └── components/     # 一目录一语义组件
└── tests/              # 单测（镜像 apps/web、apps/pm 目录风格，@/ 别名引 src）
```

## 约束

- apps/web 与 apps/pm 以 `workspace:*` 导入本包组装页面，禁止在 app 侧盲盒自造既有词汇对应的组件；
- 库只收跨故事复用的稳定视觉词汇，随故事按需增长；
- 组件沉库必同步登记 `.agents/rules/术语表.md` 的 ui组件术语词条；
- UI 内零业务规则：业务数据由调用方传入，删掉全部 UI 不影响业务建模成立。
