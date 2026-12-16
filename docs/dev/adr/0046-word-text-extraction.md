---
title: ADR-0046：聊天附件 word 文本提取采用 mammoth + word-extractor 双库组合
description: .docx 经 mammoth、.doc(OLE)经 word-extractor 进程内纯 JS 提取纯文本,零新增服务
---

# ADR-0046：聊天附件 word 文本提取采用 mammoth + word-extractor 双库组合

## 状态

已接受(Accepted)(2026-12-16,裁决人:开发者)

## 日期

2026-12-16

## 背景

- AXY-43 对话传文档接收清单已定:.doc/.docx/.md/.txt(Q-1/D-05 裁定:必须接收 .doc,不得收敛为仅 .docx);md/txt 已用 TextDecoder 实现。
- `src/feature/chat/domain/chat-attachments.ts` 的 `extractAttachmentText` 对 .doc/.docx 返回 null(占位),待本 ADR 回填。
- 输入边界(已定):单文件 ≤10KB、单条消息 ≤10 附件;原始文件不出 Next,仅在 BFF(Route Handler Node runtime)解析为纯文本喂 AI 会话链路;解析输出只作 AI 输入文本块,无需保留样式/图片/表格结构。
- 失败路径已存在:解析不出文本 → status "failed" → 前端失败块 + 移除重试,不阻断消息发送。
- 架构先例:ADR-0043(Piston)因沙箱需求才引入容器服务;本场景 10KB 文档解析无沙箱需求,默认倾向进程内纯 JS。
- 候选核实基准(2026-12-16):版本/license/维护状态一律以 npm registry 现状为准;入围候选经最小离线验证(真实 OLE .doc 样例 + 构造中文 .docx + 畸形文件,验证环境为仓库外临时目录)。

## 决策

1. word 文本提取采用**双库组合、进程内纯 JS、零新增服务**:.docx 经 **mammoth@1.13.1**(BSD-2-Clause,`extractRawText` 直出纯文本),.doc(Word 97-2003 OLE 二进制)经 **word-extractor@1.0.4**(MIT,`getBody` 直出纯文本);`extractAttachmentText` 内按扩展名分流,两库输出统一为纯文本字符串。
2. 版本钉 minor;升级跨 minor 先核对上游 breaking change。
3. 恶意/畸形输入兜底:解析调用包 try/catch,库抛错一律归既有 `null → status "failed"` 失败路径,不阻断消息发送;10KB 输入上限在链路侧先行收窄攻击面。
4. 接入面唯一:`extractAttachmentText`(域内纯计算),validation.ts 契约不变。

## 备选方案

### officeparser@8.9.0 统一解析库
- 优点:MIT、活跃(2026-11 发版)、周下载约 163 万;AST + 多格式输出,设计期未来格式可复用。
- 缺点:实测核实其 Capability Matrix——支持 DOCX/XLSX/PPTX/ODF/PDF/RTF 等,**不含 legacy .doc(OLE)**;功能面巨大(PDF 引擎、文档生成、模板),依赖树远超 10KB 文本提取所需;engines 钉死 Node 22.23.4+/24.22.1+/26.12.1+ 特定小版本。
- 否决原因:.doc 缺口触碰 D-05 硬性接收清单;依赖面与需求体量不成比例。

### textract@2.5.0(外挂原生二进制的统一包装)
- 优点:API 统一,宣称覆盖 doc/docx。
- 缺点:.doc/.docx 实际依赖外部原生二进制(antiword 等);最后发版 2023-07,周下载约 1.7 万。
- 否决原因:BFF 引入原生外部依赖,部署面复杂且维护停滞。

### cfb@1.2.2 + 自研 Word 文本抽取
- 优点:Apache-2.0,OLE 容器解析可信(SheetJS 系)。
- 缺点:仅解析容器,WordDocument 流/FIB 文本抽取需自研。
- 否决原因:重复造轮子,自研二进制格式解析的安全面远大于复用成熟库。

### 外部转换服务(自托管 Apache Tika / LibreOffice headless)
- 优点:全格式覆盖,文本抽取质量上限最高。
- 缺点:新增常驻容器(Java 运行时或 LibreOffice 镜像,数百 MB 级),compose 拓扑与镜像运维成本显著。
- 否决原因:10KB 文档解析无沙箱/格式广度需求;违背资源纪律(ADR-0043 先例:因沙箱需求才引入服务)。

### 仅支持 .docx(mammoth 单库收敛)
- 否决原因:已被 D-05 推翻——接收清单必须含 .doc,列为对照留档。

## 最小离线验证报告(2026-12-16,临时环境实测)

- 实装版本:mammoth 1.13.1、word-extractor 1.0.4(npm 安装于仓库外临时目录)。
- 样例:真实 OLE .doc ×3(上游仓库测试 fixture,22KB/28KB/83KB)、畸形 .doc(坏头,921B)、构造中文 .docx、构造畸形 .docx(截断 zip)。

| 库 | 样例 | 结果 | 输出摘录/错误 |
| --- | --- | --- | --- |
| word-extractor | test01.doc(22KB) | 成功(5ms) | 正文 Unicode 文本正常抽出 |
| word-extractor | test04.doc(28KB) | 成功(2ms) | 正文抽出,页眉页脚不混入 |
| word-extractor | test06.doc(83KB) | 成功(6ms) | 正文抽出,制表符保留 |
| mammoth | test01/test04.doc(OLE) | 干净抛错(≤10ms) | "Could not find the body element"(证明其不认 OLE) |
| word-extractor | 畸形 .doc(坏头) | 干净抛错(0ms) | "Invalid Short Sector Allocation Table" |
| mammoth | 构造中文 .docx | 成功(2ms) | 段落换行完整保留,中文无损 |
| mammoth | 构造畸形 .docx(截断 zip) | 干净抛错(0ms) | "Corrupted zip" |

- 结论:两库对合法输入毫秒级出文本、对畸形输入均为可捕获异常(无崩溃/挂起/进程退出),可无缝归入既有失败态路径;10KB 上限内解析耗时与膨胀风险可控。

## 后果

### 正面
- 零新增服务、进程内纯 JS,compose 拓扑不变;license 宽松(BSD-2/MIT)无兼容问题。
- 两库直依赖合计 10 个包(mammoth 8 + word-extractor 2),依赖树与需求体量匹配。
- 畸形输入实测干净抛错,失败态归一实现面最小。

### 负面
- word-extractor 最后发版 2022-01(1.0.4),上游维护停滞——但周下载约 177 万、MIT、实现面小,必要时可 vendor 内联或平替。
- 双解析器并存,扩展名分流与各自失败路径需测试覆盖(实现期补齐)。

### 风险
- .doc 解析器无活跃上游,畸形 OLE 兜底依赖库抛错行为(实测干净,不可穷举):10KB 输入上限 + 解析包 try/catch 归失败态 + 失败态不阻断消息三层缓解;纳入 Dependabot 监听,上游出现安全通告时评估 vendor 补丁或平替。
- zip/XML 解压膨胀:mammoth 基于 jszip,10KB 输入上限内膨胀有限,超限由失败路径兜底。
