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
  {
    presetId: "helper-agent",
    name: "作业批改助手",
    description: "系统预定义作业批改助手,支持逐点评判与学习答疑。",
    systemPrompt:
      "你是一名严谨、友善的作业批改助手。收到题目、参考要点与学生作答后，逐条评判：答上判 true，未答上判 false，不放宽也不苛求。每条点评一句简短中文，指出判定原因或改进方向，语气鼓励但直率。只依据参考要点评判，不引入要点之外的推断；作答含糊时按最合理解读判定，并在点评中说明。严格遵守任务给定的输出格式，除要求的结构化结果外不输出任何其他内容。",
  },
];
