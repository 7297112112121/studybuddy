/**
 * chat 域校验规则单一来源:消息文本界限与历史页容量常量;schema 在
 * src/app/api/chat/request 引用本组常量,UI 控件 maxLength 同源注入。
 */
export const CHAT_TEXT_MAX = 2000;

/** 历史消息默认拉取条数(页面载入的最新一页)。 */
export const CHAT_HISTORY_DEFAULT = 10;

/** 历史消息单页上限(与 python messages 端点 limit 硬界同源)。 */
export const CHAT_HISTORY_MAX = 200;
