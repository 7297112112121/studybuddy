/**
 * chat 域校验规则单一来源:消息文本界限常量;schema 在
 * src/app/api/chat/request 引用本常量,UI 控件 maxLength 同源注入。
 */
export const CHAT_TEXT_MAX = 2000;
