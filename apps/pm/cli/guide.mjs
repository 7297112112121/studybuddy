/**
 * 引导文案(ITEM-3,BR-03/BR-05):配置缺失/令牌无效时输出配置路径与获取
 * 步骤,替代报错堆栈;文案锚点供验收与测试断言。
 */

/**
 * 配置缺失引导(BR-03):须含配置路径与"管理端生成令牌"步骤。
 * @param {string} command 触发引导的子命令名(pull/commit)
 * @returns {string} 多行引导文案
 */
export function missingConfigGuide(command) {
  void command;
  // TODO(ITEM-3): 文案含 ~/.studybuddy/.pm/config.json、serverUrl/token 字段、
  // 管理端「CLI 令牌」区块生成步骤
  throw new Error("NOT_IMPLEMENTED: missingConfigGuide");
}

/** 令牌无效引导(BR-05):指明重新生成令牌并更新配置。 */
export function invalidTokenGuide() {
  // TODO(ITEM-3): 文案含重新生成与更新配置步骤
  throw new Error("NOT_IMPLEMENTED: invalidTokenGuide");
}
