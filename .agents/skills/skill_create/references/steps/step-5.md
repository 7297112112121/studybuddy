# 步骤 5：自检清单与交付

- [ ] 复述确认已通过?
- [ ] 准入条件与硬门禁已包含?
- [ ] 引入 rules 规则时 frontmatter `discipline` 列表已声明对应文件全名(与 `.agents/rules/` 实际文件一致,含 `.md`)?
- [ ] 纪律规则只写消费方式与缺失行为,未复制正文?
- [ ] 上下文工程合规:不重复注入已在上下文出现的内容、按需加载、不引导会话内热加载或切换工具?
- [ ] 与其他技能无职责重叠步骤?
- [ ] 「轻量级主控 + 按步细则(steps/ 拆分或单用途文件)」分离已实现?
- [ ] 格式符合本地系统的 frontmatter 解析要求?

全部通过后交付;入库后跑 `node .agents/skills/skill_create/scripts/check-discipline-bindings.mjs` 校验 discipline 声明(见 SKILL.md 关联技能)。
