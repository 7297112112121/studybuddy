/**
 * CLI 令牌区块(ITEM-3,D-11):列表页内嵌"CLI 令牌"管理入口。
 * 生成即覆盖旧值(D-06),明文仅展示一次(C-02)。
 */
"use client";

/** 事件回调签名:签发成功回调携带一次性明文,由本区块内展示,不外传。 */
export type CliTokenSectionProps = {
  onIssued?: (token: string) => void;
};

/** 「CLI 令牌」区块:说明文案+生成按钮+一次性明文展示。 */
export function CliTokenSection(_props: CliTokenSectionProps) {
  // TODO(ITEM-3): 签发按钮 → requestIssueCliToken → 明文一次性展示 + 复制提示;
  // 失败分支按错误码呈现(UNAUTHORIZED → 登录引导)
  void _props;
  return null;
}
