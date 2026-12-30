/**
 * 全站界面风格样式契约单元测试:读取 globals.css 断言极简白作用域令牌
 * 块与毛玻璃基线声明在位(样式层无渲染单测管线,同 StarsBackground 的
 * 静态声明断言先例)。AXY-61 设计期预期红(实现缺失型)。
 * 对齐锁定:作用域选择器与关键令牌值改动即有意变更,须同步本测试。
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

const SKIN_SELECTOR = ':root:has([data-skin="minimal-white"])';

/** 取选择器起首个花括号块内容(顶层规则,嵌套无)。 */
function ruleBlock(source: string, selector: string): string | null {
  const start = source.indexOf(selector);
  if (start === -1) return null;
  const open = source.indexOf("{", start);
  const close = source.indexOf("}", open);
  if (open === -1 || close === -1) return null;
  return source.slice(open + 1, close);
}

describe("globals.css 界面风格作用域(极简白)", () => {
  it("存在极简白作用域令牌块,核心表面令牌为白底墨黑主色", () => {
    const block =
      ruleBlock(css, `${SKIN_SELECTOR} {`) ?? ruleBlock(css, SKIN_SELECTOR);
    expect(block).not.toBeNull();
    expect(block).toContain("--card: #ffffff");
    expect(block).toContain("--foreground: #1a1a2e");
    expect(block).toContain("--primary: #1a1a2e");
    expect(block).toContain("--primary-foreground: #ffffff");
    expect(block).toContain("--border: #e5e7eb");
    expect(block).toContain("--ring: #1a1a2e");
  });

  it("极简白作用域下毛玻璃卡面退化为纯白实底细描边轻阴影,无背景模糊", () => {
    const block =
      ruleBlock(css, `${SKIN_SELECTOR} .glass-card`) ??
      ruleBlock(css, `${SKIN_SELECTOR} :where(.glass-card)`);
    expect(block).not.toBeNull();
    expect(block).toContain("background-image: none");
    expect(block).toContain("background-color: var(--card)");
    expect(block).toContain("backdrop-filter: none");
  });
});

describe("globals.css 毛玻璃基线不回退", () => {
  // :root 语义 token 真源随 ADR-0027 语义块沉库至 @studybuddy/ui/tokens.css,
  // 本断言随真源迁移改读包内 tokens.css(路径相对 apps/web cwd)。
  it(":root 默认语义主色仍取自品牌 aqua(毛玻璃基线)", () => {
    const tokens = readFileSync(
      resolve(
        process.cwd(),
        "../../packages/studybuddyui/src/tokens/tokens.css",
      ),
      "utf8",
    );
    const rootBlock = ruleBlock(tokens, ":root {");
    expect(rootBlock).not.toBeNull();
    expect(rootBlock).toContain("--primary: var(--aurora-aqua)");
  });
});
