/**
 * 服务端留痕(ADR-0035 pino):JSON 行写 stdout,级别经 LOG_LEVEL 调节;
 * 不启用 transport/pretty;客户端留痕仍 console.error。
 */
import pino from "pino";

export const logger = pino({ level: process.env.LOG_LEVEL ?? "info" });
