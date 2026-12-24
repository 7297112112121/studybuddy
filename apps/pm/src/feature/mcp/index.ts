/** MCP 域 barrel:唯一公共契约出口(对齐 apps/pm 域 barrel 约定)。 */
export {
  mcpToolSpecs,
  entryToolSpecs,
  numberingToolSpecs,
  type McpToolSpec,
  type McpToolOutcome,
} from "./application/registry";
export {
  toToolErrorOutcome,
  ERROR_TEXT,
  FALLBACK_TEXT,
} from "./application/error-mapping";
export { buildMcpServer } from "./infrastructure/mcp-server";
export { handleMcpRequest } from "./infrastructure/handle-request";
