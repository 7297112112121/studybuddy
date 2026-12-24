---
title: ADR-0043：课堂代码执行环境采用自托管 Piston
description: 代码执行唯一经自托管 Piston(Isolate 沙箱),四档语言全支持,禁止公共执行 API;交互式运行经 SSE+POST 与 Piston connect 桥接
---

# ADR-0043：课堂代码执行环境采用自托管 Piston

## 状态

已接受（2026-12-21 合并 ADR-0044：交互式运行通道采用 SSE+POST 双通道与 Piston connect 桥接）

## 日期

2026-12-13（2026-12-14 合并交互式运行通道条款；2026-12-21 合并 ADR-0044）

## 背景

- AXY-38 课堂代码运行需一键执行学生代码并回收输出/报错,10 秒硬超时(AXY-38 proposal D-01)。
- 顶层规则:代码内容不经任何通道外发第三方 → 云端执行 API(Piston 公共 API、Judge0 云等)一律不可选,执行环境必须自托管。
- 服务器资源纪律:开发/测试共居 2核4G,执行方案必须限额可控。
- 可运行语言集合(AXY-38 proposal C-1)由本 ADR 回填。
- AXY-42 交互式运行需程序运行中多次提交输入并分批回收输出(AC-1/AC-2),等待输入与执行中呈现可分辨(AC-3),覆盖式重跑需终止旧运行(AC-6)。
- AXY-42 proposal D-02:等待输入判定信号来自执行环境;D-03:等待输入暂停计时,不因等待终止。
- 原 ADR-0044 背景:原 ADR-0043 条款 5 将 `/api/v2/connect` WebSocket 交互端点明文预留归 AXY-42 另立 ADR;原 ADR-0030:双向实时需求出现时另立 ADR,不改造 SSE 通道本体。
- Piston 上游 readme(master 链源)核实:`/api/v2/connect` 协议齐备——`init`(参数同 execute,stdin 丢弃)/`runtime`/`stage`/`data`(双向 stdin 写入与 stdout/stderr 流式回收)/`signal`(终止)/`exit`/`error`,关闭码 4000~4005;无显式"等待输入"事件(进程阻塞态不外露);stdin 写入经管道缓冲排队;`run_cpu_time` 可承载不计等待的 CPU 时长上限。
- 顶层规则:代码内容与输入零外发;Piston 仅内网绑定,浏览器不可达。

## 决策

### 执行环境（原 ADR-0043）

1. 执行环境唯一经自托管 Piston:镜像 `ghcr.io/engineer-man/piston`(版本钉 tag 禁 latest),独立容器服务,Next 业务层经 `POST /api/v2/execute` HTTP 调用,零新增 npm 依赖;
2. 可运行语言集合=python / javascript / java / cpp 四档全支持(Piston 运行时包覆盖;cpp 对应 c++ runtime),运行时包安装经容器内 CLI,安装清单归部署配置;
3. 超时与限额经 API 参数强制:`run_timeout=10000`(10 秒,AXY-38 D-01)、`run_memory_limit` 显式设定(具体值归设计期);输出回收取 `run.stdout`/`run.stderr` 分离字段与 `status`(TO=超时/RE/SG/OL/EL/XX)映射本域终态;
4. 部署:Piston 为 compose 独立服务,`privileged` 必需(Isolate 沙箱机制),仅 compose 内网暴露,宿主前置条件 cgroup v2;ADR-0016 拓扑由五服务扩展加此执行服务;
5. 交互式运行经 `/api/v2/connect` WebSocket 桥接(见下「交互式运行通道」条款;原「不使用该端点」条款经 ADR-0044 取代);非交互执行输出为结束后一次回收呈现。

### 交互式运行通道（原 ADR-0044）

1. 前端↔Next:下行经 SSE 流(输出批次/阶段变化/等待提示/终态事件),上行经普通 POST(输入提交、覆盖式重跑的终止指令);新建运行域独立流端点,不改造 ADR-0030 chat SSE 通道本体。
2. Next↔Piston:Next 服务端为 WebSocket 客户端连接 `/api/v2/connect`,桥接层持有连接、转发 `data`/`signal`、回收 `exit` 驱动终态落库;WS 客户端用 Node 内建 WebSocket,零 npm 依赖(前置:部署面 Node≥22,核对入部署清单)。
3. 交互会话 `init` 参数:`compile_timeout=10000` 与 `run_timeout=60000` 为兜底,`run_cpu_time=10000` 承载 10 秒累计执行上限——等待输入不计 CPU 时长,引擎侧直接满足 AC-5,BR-03 由引擎条款承载;`run_memory_limit` 沿用上文限额。引擎限额配置值即单次请求上限,部署面须经 Piston 容器环境变量对齐:`PISTON_RUN_TIMEOUT=60000`、`PISTON_RUN_CPU_TIME=10000`、`PISTON_COMPILE_TIMEOUT=10000`(开发面见 compose.dev.yaml,生产部署清单同步)。
4. 等待输入为呈现级判定:桥接层基于执行环境事件流(run 阶段存续且暂无输出流)推导,经 SSE 下发提示;前端不自持推断;输入提交窗口=运行阶段全程(stdin 管道排队保证送达时序),等待提示不构成任何提交或重跑门控。
5. 三路否决:前端直连 Piston、Next 起 WebSocket 服务端、Next 自管子进程执行(理由见备选方案)。

## 备选方案

### 浏览器内执行(Pyodide 等)
- 优点:零服务端资源、天然隔离、代码零出浏览器。
- 缺点:Java/C++ 无法支持,可运行集合缺口大;运行时资产体积大。
- 否决原因:四档覆盖面不足,AC-4 例外面过大。

### 自托管 Judge0
- 优点:多语言全支持,沙箱成熟。
- 缺点:Java 运行时内存开销大,2核4G 共居压力最高;服务面更重。
- 否决原因:共居资源纪律下开销不可控。

### 应用进程内子进程执行
- 优点:零新增服务,实现最简。
- 缺点:无隔离,在应用宿主机直接执行不可信代码。
- 否决原因:安全面与隔离要求冲突。

### Piston 公共 API
- 优点:零部署成本。
- 缺点:代码外发第三方(顶层规则禁止);2026-02 起需授权且不对个人/课程项目发放。
- 否决原因:违反顶层规则,授权路径不可行。

### 轮询(输出分页拉取+POST 提交)
- 优点:传输形态最简,无流通道。
- 缺点:延迟与请求量随交互频次劣化,批量刷新语义下体验打折。
- 否决原因:同面需求下体验全面劣于 SSE,且仍有桥接层状态管理成本。

### 前端直连 Piston WebSocket
- 优点:零中转层。
- 缺点:Piston 仅内网绑定浏览器不可达;绕过统一接口端点壳与会话校验。
- 否决原因:部署与架构双违反。

### Next 起 WebSocket 服务端
- 优点:前端双向实时原生。
- 缺点:App Router Route Handler 不支持 WS upgrade,自改服务器属框架未公开 API。
- 否决原因:违反框架设计禁令。

### Next 自管子进程执行
- 优点:不经 Piston,桥接最简。
- 缺点:无隔离,应用宿主机直接执行不可信代码。
- 否决原因:违反本文执行环境隔离条款(已否决过一次)。

## 后果

### 正面
- 四档语言全支持,C-1 回填无例外;Isolate 沙箱为执行不可信代码的成熟隔离面;超时/内存/输出长度(OL/EL)均有引擎级强制,服务端实现面最小。
- 复用 ADR-0030 SSE 形态经验,Next 侧流式链路成熟;引擎侧 CPU 时长上限直接承载 AC-5,业务侧不自持计时器,跨层超时口径归一;零 npm 依赖新增。

### 负面
- 引入 privileged 容器(宿主攻击面扩大),依赖钉版本与内网暴露缓解;
- 共居服务器新增 Piston 常驻与运行时镜像开销;
- 运行时包需按容器内 CLI 安装,部署与升级多一道运维动作;
- 桥接层有状态(每会话一条 Piston WS 连接),Next 应用服务"无状态"声明收窄为"桥接态随会话瞬态";运行记录持久化仍归业务层(ADR-0029 边界不变);
- 依赖部署面 Node≥22(内建 WebSocket),入部署前置清单。

### 风险
- privileged 容器逃逸风险:仅 compose 内网暴露、镜像钉版本、纳入 Trivy 扫描面,升级前核对上游安全通告;
- 宿主 cgroup v2 前置不满足时 Piston 无法运行:部署清单显式声明前置检查;
- 钉版 digest 镜像对 `/api/v2/connect` 的实际可用性须经冒烟核实(镜像基于 master 链源,协议以上游 readme 为准);冒烟不过时回本 ADR 走备选评审;
- 桥接断线/重连语义与事件补偿设计期定,覆盖式重跑与终止指令的竞态单点化(AXY-42 proposal TR-06)。

### 已知限制(2026-12-14 实测核实)

- **signal 通道上游缺陷**:Piston 上游(v2.js `emit('signal')` 与 job.js `on('kill')` 事件名不配对,master 链源同病)`signal` 消息不生效,经该通道无法即时回收会话进程。
- **终止语义折衷**:用户终止=桥接立即关闭 WS 并落"已终止"记录(用户层即时收口);底层进程由引擎墙钟兜底延迟回收(最长 60 秒,`PISTON_RUN_TIMEOUT`),期间会话标识已作废、输入与流订阅不再受理。
- **WS 关闭不清理 job**:桥接侧 WS 断开不触发引擎侧 job 清理,并发占用以 `max_concurrent_jobs` 上限兜底;上游修复 signal 通道后终止语义可回归 SIGKILL 即时回收,届时同步修订。