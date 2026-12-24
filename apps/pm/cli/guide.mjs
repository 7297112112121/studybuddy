/**
 * 引导文案(ITEM-3,BR-03/BR-05):配置缺失/令牌无效时输出配置路径与获取
 * 步骤,替代报错堆栈;文案锚点供验收与测试断言。
 */

/**
 * 配置缺失引导(BR-03):含子命令名、配置路径、字段与获取步骤。
 * @param {string} command 触发引导的子命令名(pull/commit)
 * @returns {string} 多行引导文案
 */
export function missingConfigGuide(command) {
  return [
    `PM CLI 未配置,无法执行 ${command}。`,
    "配置文件:~/.studybuddy/.pm/config.json(字段:serverUrl、token)",
    "获取步骤:",
    "  1. 打开管理端并登录;",
    "  2. 在内容列表页「CLI 令牌」区块生成令牌(明文仅显示一次);",
    "  3. 运行:pnpm --filter pm cli -- config --server-url <服务地址> --token <令牌>",
    "     之后重新运行本命令。",
  ].join("\n");
}

/** 令牌无效引导(BR-05):指明重新生成令牌并更新配置。 */
export function invalidTokenGuide() {
  return [
    "PM CLI 令牌无效或已被重新生成覆盖。",
    "请到管理端「CLI 令牌」区块重新生成令牌,并更新 ~/.studybuddy/.pm/config.json 的 token 字段后重试。",
  ].join("\n");
}
