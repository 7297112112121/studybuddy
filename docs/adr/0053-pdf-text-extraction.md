---
title: ADR-0053：课表 PDF 文本提取采用 pdfjs-dist Node legacy 构建
description: 进程内纯 JS 提取带坐标文本项(cMaps/标准字体本地文件),坐标经 viewport 变换归一供规则解析
---

# ADR-0053：课表 PDF 文本提取采用 pdfjs-dist Node legacy 构建

## 状态

已接受(Accepted)(2026-12-23,裁决人:开发者)

## 日期

2026-12-23

## 背景

- AXY-63 课表上传需要从教务系统 PDF 提取带版面坐标的文本项(`PdfTextItem {text,x,y}`),再经 `parseTimetablePdf` 规则解析出课程草稿;只在 Next Route Handler(Node runtime)进程内完成,不新增服务,不调用外部模型。
- 样例 PDF 使用 Adobe-GB1 非内嵌中文字体且页面 `/Rotate 90`(文本以旋转姿态绘制),提取库必须支持内置 CMap 与标准字体资源,并能给出每段文本的位置。
- 既有提取边界 `src/feature/calendar/domain/timetable-pdf.ts` 的 `extractPdfPageTexts` 为占位抛错,待本 ADR 选型回填;失败向上抛出由导入用例归一为 `INVALID_INPUT` 字段级错误(`fieldErrors.dataUrl`)。
- 架构先例:ADR-0046 对 word 附件采用进程内纯 JS 提取;本场景 PDF 体量上限 5MB,同样无沙箱或外部转换服务需求。

## 决策

1. 采用 **pdfjs-dist@6.5.438**(Apache-2.0,Node 引擎 `>=22.13.0 || >=24`),使用 Node legacy 构建 `pdfjs-dist/legacy/build/pdf.mjs` 的 `getDocument` + `getTextContent`;版本精确钉住,跨 minor 升级先核对上游 breaking change。
2. 资源定位:`cMapUrl` 指向包内 `cmaps/`、`standardFontDataUrl` 指向包内 `standard_fonts/`,`cMapPacked: true`;通过 `createRequire(import.meta.url).resolve("pdfjs-dist/package.json")` 解析包根目录并保留正斜杠结尾(pdfjs 6 要求 trailing slash,Node 二进制数据工厂走 `fs.readFile`)。
3. 坐标归一:文本项位置取 `item.transform` 平移分量经 `page.getViewport({scale: 1}).transform` 映射为阅读坐标(x 向右、y 向下),覆盖 `/Rotate 90` 版面;空白文本项丢弃。
4. 运行时与构建:Next 配置 `serverExternalPackages: ["pdfjs-dist"]` 走原生 require,`outputFileTracingIncludes` 为上传路由追踪 `package.json`、`legacy/build`、`cmaps`、`standard_fonts`;`useWasm: false` 不依赖 wasm 资源。
5. 接入面唯一:`extractPdfPageTexts`(域内边界);`parseTimetablePdf` 保持纯函数不变;解析调用包 try/catch,任何抛错归识别失败字段级错误。
6. `@napi-rs/canvas` 由 pdfjs-dist optionalDependencies 带入,仅渲染路径使用,文本提取不调用。

## 备选方案

### unpdf
- 优点:面向 serverless 的 pdfjs 封装(workerless 构建),API 轻量。
- 缺点:仍经 PDF.js `getTextContent` 取坐标,资源目录/非内嵌中文字体支持需额外核实;封装层可调参数少于直接使用 pdfjs-dist。
- 否决原因:坐标提取仍需自写适配,选型收益有限;直接依赖官方包可精确控制 cMaps 与版本。

### pdf2json
- 优点:纯 JS 直出带坐标 JSON,无需 worker。
- 缺点:维护与类型体验较弱,Adobe-GB1 非内嵌字体与旋转页面支持不确定。
- 否决原因:样例字体/旋转版面风险高,官方 pdfjs 链路验证更充分。

### pdf-parse
- 优点:API 极简,直出纯文本。
- 缺点:不暴露文本坐标,无法定位星期列/节次时间/单元格。
- 否决原因:不满足规则解析的版面输入要求。

### 系统 pdftotext(poppler)
- 缺点:本机对样例 PDF(Adobe-GB1 非内嵌字体)提取失败;引入外部原生二进制依赖,部署面复杂。
- 否决原因:样例不可用且违背进程内纯 JS 先例。

## 最小离线验证报告(2026-12-23,本地临时环境实测)

- 实装版本:pdfjs-dist 6.5.438(pnpm 安装于工作树,`@napi-rs/canvas` optional 依赖随装)。
- 样例:本地教务课表 PDF(2 页,含个人信息,仅本地读取,未入库);畸形输入 `%PDF-1.4\nbroken` 字节。

| 样例 | 结果 | 摘要 |
| --- | --- | --- |
| 本地课表 PDF(2 页) | 成功 | 提取 135/110 个文本项;`parseTimetablePdf` 返回 ok,解析出 20 门课程(覆盖周一~周五);全部课程标题/起止时刻/周次合法,场地教师非空 20/20;控制台与文档仅记录去敏汇总,不输出课程/个人信息 |
| `%PDF-1.4\nbroken` | 干净抛错 | 提取 promise 拒绝,无崩溃/挂起,由导入用例归一为字段级识别失败 |

- 结论:pdfjs-dist legacy 构建能正确读取样例的 Adobe-GB1 非内嵌中文字体与 `/Rotate 90` 页面坐标;畸形输入抛错可控;5MB 上限内进程内解析可行。

## 后果

### 正面
- 零新增服务、进程内运行;Apache-2.0 许可无兼容问题。
- 包内自带 cmaps/standard_fonts,覆盖样例的 Adobe-GB1 字体;坐标包含 transform/width,版面解析稳定。
- 接入面唯一,失败路径归一到既有字段级错误。

### 负面
- 依赖体量较大(legacy build 约 15MB,cmaps/standard_fonts 约 2.3MB),需在 standalone 产物追踪资源目录。
- 随附 optional `@napi-rs/canvas` 原生包,镜像体积略增;文本提取路径不触发渲染。

### 风险
- pdfjs 6 对资源 URL 尾斜杠/本地路径敏感,部署形态变化时需回归上传接口;`outputFileTracingIncludes` 已显式纳入资源目录。
- 样例仅覆盖单一学校版式,后续多校版式或换行/字段拆分变化经 parser 规则扩展,不更换提取库。
