import type { KnipConfig } from "knip";

const config: KnipConfig = {
  // studybuddyui 为 UI 草稿工作区（独立 Vite 工具链），不纳入主应用死代码分析。
  ignoreWorkspaces: ["packages/studybuddyui"],

  ignoreDependencies: ["lint-staged", "@next/playwright"],

  workspaces: {
    ".": {
      entry: [
        "src/app/**/*.{ts,tsx}",

        "src/components/ui/**/*.tsx",
        "tests/**/*.test.{ts,tsx}",
        "e2e/**/*.spec.ts",
      ],

      project: [
        "src/**/*.{ts,tsx}",
        "src/**/*.css",
        "tests/**/*.{ts,tsx}",
        "e2e/**/*.ts",
        "scripts/**/*.mjs",
      ],
    },
  },
};

export default config;
