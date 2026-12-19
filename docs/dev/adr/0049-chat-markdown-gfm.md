---
title: ADR-0049：聊天消息 markdown 渲染启用 remark-gfm
description: 修订 ADR-0039 第 5 条，引入 remark-gfm 解析表格、删除线、待办清单与自动链接
---

# ADR-0049：聊天消息 markdown 渲染启用 remark-gfm

## 状态

已接受(2026-12-20,裁决人:开发者)

## 日期

2026-12-20

## 背景

- AXY-54 用户故事(已批准)要求助手气泡按可读排版呈现表格、代码块、删除线、待办清单与自动链接;现 `ChatMarkdown` 仅按 CommonMark 渲染,表格露出原始竖线文本。
- ADR-0039 第 5 条明确「GFM 不随本决策引入,需要时评审 `remark-gfm`」;第 1 条要求 markdown 一律经 react-markdown,禁止手写正则替换。
- 现有直接依赖 `react-markdown@10.1.0`;`pnpm-lock.yaml` 中 website 侧已存在 `remark-gfm@4.0.1`。

## 决策

1. 新增直接依赖 `remark-gfm`(官方 unified/remark 生态 GFM 插件,MIT,4.x minor 随 lockfile 锁定),与 `react-markdown@10.1.0` 配套;
2. `ChatMarkdown` 经 `remarkPlugins={[remarkGfm]}` 启用 GFM,解析表格、删除线、待办清单与自动链接;
3. 新增元素样式仍经 `components` 映射手写 Tailwind(不引 @tailwindcss/typography);
4. **修订 ADR-0039 第 5 条**:GFM 暂缓条款改为「启用 `remark-gfm`」;ADR-0039 第 1–4 条不变(react-markdown 唯一、不启用 rehype-raw、手写样式、仅 assistant 气泡)。

## 备选方案

### 自研 remark 插件仅解析表格
- 缺点:需自维护 GFM 表格语法与边界,且删除线/待办/自动链接仍需重复实现。
- 否决原因:违背 ADR-0039「不手写」边界,维护成本高。

### 手写正则替换
- 否决原因:ADR-0039 第 1 条已否决;安全边界不可控。

### 更换渲染库
- 否决原因:ADR-0039 备选方案已评审否决,不重开。

## 后果

### 正面
- 标准插件覆盖 story AC-1/AC-4;GFM 语法随上游维护。
- 不启用 rehype-raw 的裸 HTML 转义边界保持不变。

### 负面
- 新增一个直接依赖,需随 `react-markdown` 主版本升级核对兼容。

### 风险
- 自动链接将 URL 转为外链:沿用 react-markdown 默认 URL 安全过滤与既有 `a` 外链属性(`target="_blank"`、`rel="noreferrer"`)。
- GFM 附带脚注等语法不在 story AC 范围,不单独承诺样式。