# 步骤 6：交接摘要与汇报

先写交接摘要 `<树根>/HANDOFF.md`(不入库、随树回收):树路径/分支/基分支/端口库名、故事编号名称与 story/proposal 路径、澄清期已批准裁决、当前阶段与下一步(启动技能)、属主窗口职责与纪律依赖提示、事件流状态。

资源纪律(交接提示随附):仅人工在场调试的树起 dev server/agent-service,其余树只跑测试不起服务;next build 不跨树并行;docs/studybuddyui 类树不起服务、可暂缓 npm ci。

汇报:树路径、分支、基分支、Next/agent 端口、业务库与框架库名、Redis db、.env 五项核对结果、npm ci 结果;提醒新树首次调试前手工改 .vscode/launch.json 的 --port,并提醒开发者开属主窗口(新会话起手必读 HANDOFF.md)。
