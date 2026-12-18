/**
 * 系统预定义 agent 定义文件(AXY-50,开发者维护,随部署自带——D-01):
 * 每个条目实例化一份到管理员账户(快照,D-02);模型绑定不在文件内
 * (各部署模型配置管理员自建,添加后经白名单换绑,story 裁决)。
 * 结构类型本地自持(config 不反向依赖 feature 运行时);运行时校验
 * 真源在 feature/preset-agent/validation.ts(zod,同源 adminAgentChatConfigSchema),
 * 失配条目在读取期剔除(BR-06)。新增条目:append 一项,presetId 保持
 * 稳定(kebab-case,登记表以它为防重键)。
 */
import type { AdminAgentChatConfigInput } from "@/feature/admin/validation";

export type PresetAgentDefinition = {
  /** 稳定标识(防重键):kebab-case,一经发布不再改改名。 */
  presetId: string;
  /** 展示名(≤50,复用管理端界限)。 */
  name: string;
  /** 一句话说明(预定义区清单展示)。 */
  description: string;
  /** 系统提示词(可选,≤8000,留空走框架出厂默认)。 */
  systemPrompt?: string;
  /** 对话配置(可选,结构同管理端 chatConfig,留空走框架出厂默认)。 */
  chatConfig?: AdminAgentChatConfigInput;
};

/** 预定义清单:随部署自带;空数组即管理面板空态(AC-6)。 */
export const PRESET_AGENTS: PresetAgentDefinition[] = [
  // D2 占位条目(AXY-50 编码期,开发者已授权):仅保接口轨与演示可跑,
  // 提示词/对话配置留空走框架出厂默认;实际内容由开发者替换后随条目
  // 即时生效(文件为运行时读取,实例化为快照不跟随文件更新,D-02)。
  {
    presetId: "helper-agent",
    name: "学习助手",
    description: "系统预定义学习助手(占位条目,内容待开发者替换)。",
  },
];
