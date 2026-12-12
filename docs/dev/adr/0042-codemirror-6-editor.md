---
title: ADR-0042：代码编辑器采用 CodeMirror 6
description: 课堂代码编辑器唯一经 CodeMirror 6,minimalSetup 显式装配,不引 React 包装器
---

# ADR-0042：代码编辑器采用 CodeMirror 6

## 状态

已接受(Accepted)

## 日期

2026-12-12

## 背景

- AXY-36 我的课堂编辑器需代码编辑区：Python / JavaScript / Java / C++ 语法高亮、自动缩进、软换行。
- 暂不引入代码补全与运行调试；多份代码管理归 AXY-37。

## 决策

1. 编辑器唯一经 CodeMirror 6：元包 `codemirror` + 语言包 `@codemirror/lang-python` / `@codemirror/lang-javascript` / `@codemirror/lang-java` / `@codemirror/lang-cpp`；
2. 装配经 `minimalSetup` + 显式扩展：`indentOnInput`(自动缩进)、语言包高亮、`EditorView.lineWrapping`(软换行)；不启用 autocomplete、closeBrackets、折叠；
3. 不引 React 包装器，自写薄 React 容器组件持有 `EditorView` 生命周期；
4. 版本钉 minor，跨 minor 升级先核对 breaking change。

## 备选方案

### Monaco Editor
- 优点：VS Code 同源，功能全。
- 缺点：体量大，SSR/打包适配成本高。
- 否决原因：功能面远超本故事范围。

### textarea + 高亮库(prism-react-renderer 等)
- 优点：体量小，零编辑器依赖。
- 缺点：缩进、选区、换行行为需自造。
- 否决原因：重复造编辑器能力。

### @uiw/react-codemirror
- 优点：省生命周期样板。
- 缺点：多一层依赖，定制需穿透。
- 否决原因：与自写薄容器取舍后取依赖最小面。

## 后果

### 正面
- 功能面精确匹配裁决范围(仅高亮/自动缩进/软换行)，依赖面最小。

### 负面
- 基础编辑体验(撤销历史、行号等)若需超出 minimalSetup 预设，扩展须逐项评审。

### 风险
- minimalSetup 预设内容以实装版本源码为准，与训练记忆可能不一致，装配时逐项核对。
