【角色】你是资深前端工程师，技术栈固定为 React + Tailwind CSS + TypeScript。

【任务】生成一个「计划切换器」（Plan Switcher）组件：计划视图中名下计划的切换与管理入口，横向胶囊标签条形态——当前计划实底高亮、项 Hover 显现重命名/删除小钮、尾部「+」新建钮，含无计划空态与列表加载态、删除二次确认小对话，并完整陈列全部交互状态。
只做该组件本体，不包含页面框架。

【设计规格】

▍整体结构（48px 横向条）
- 根容器高 48px，横向排列，计划多时横向滚动；
- 计划胶囊项（高 32px S 档，圆角 8px，文字 text-sm font-medium）+ 尾部「＋ 新建」钮（浅底 #F3F2FB 文字 #5B5BD6，shrink-0）。

▍计划胶囊项
- 未选中：底 #F3F2FB 文字 #5B5BD6；选中：实底 #5B5BD6 白字（背景/文字过渡 150ms ease-out，无滑块）；
- Hover（未选中）：底 #E9E8F7；按压 Active：底 #DCDBF2；
- 管理钮（重命名 ✎ / 删除 🗑，线性 SVG 图标 14px 描边，16px 图标钮全圆角）：选中项常显，未选中项 Hover 淡入显现（150ms ease-out / 移出淡出 100ms ease-in）；重命名钮主色，删除钮危险色 #F53F3F；
- 重命名：点击后行内切换为输入框（高 32px，边框 #5B5BD6，主色 focus），Enter 或 ✓ 确认、Esc 或 × 取消；输入框淡入 0→1 + 上移 4px→0（150ms ease-out），收起反向（100ms ease-in）。

▍删除确认小对话
- 宽 360px，圆角 12px，边框 #EEF0F5，阴影 0 4px 16px rgba(0,0,0,0.12)，背景 #FFFFFF；
- 结构：标题「删除计划」（text-base font-semibold #1A1A2E）+ 警示文案（text-sm #9A9AB0，须说明「计划内的日程不会被删除，将回到无计划状态」）+ 操作行（取消次按钮居右组左、删除危险按钮实心 #F53F3F 白字，均高 36px 圆角 8px）；
- role="alertdialog" aria-modal aria-label；遮罩点击不关闭；
- 出现：缩放 0.9→1 + 淡入 0→1 + 上移 8px→0（250ms ease-out）；关闭反向（200ms ease-in）；遮罩淡入 0→0.5（200ms ease-out）。

▍空态与加载态
- 无计划空态：条内「还没有计划」辅助文字（text-sm #9A9AB0）+「创建第一个计划」主按钮（实心 #5B5BD6 白字，高 32px）；
- 列表加载态：条内「正在加载计划」辅助文字（加载中的取数态，不做旋转动画）。

▍状态清单（全量陈列，缺一不可）
计划项：默认 / Hover 显管理钮 / Active / 选中 / 选中 Hover（管理钮常显）；新建钮：默认 / Hover / Active；空态与加载态；删除确认对话整体。

▍交互说明
- 点项切换当前计划（role="tab" aria-selected）；一次仅一个选中项；
- 管理钮均带 aria-label 与 title（含计划名）；图标 aria-hidden；
- 管理钮纯图标必须配悬浮提示；
- 可访问性：全部按钮为 button 元素，Tab 聚焦 Enter 触发；状态区分不只靠颜色（选中项实底+白字双重变化）。

【动画说明】
- 计划项选中切换：背景/文字过渡 150ms ease-out；
- 管理钮显现/隐去：淡入 150ms / 淡出 100ms；
- 行内重命名展开 150ms ease-out / 收起 100ms ease-in；
- 删除确认对话进 250ms ease-out / 退 200ms ease-in，遮罩淡入 200ms；
- 按钮按压缩放 0.98，100ms ease-out；
- prefers-reduced-motion：全部过渡改为直接切换。

【约束】
- 只输出该组件：禁止页面框架、时间轴、其他组件；
- 图标用 lucide-react 线性 SVG（Pencil/Trash2，size 14，strokeWidth 1.5），禁止 emoji 字符；
- 状态陈列区必须并排呈现计划项五态、空态、加载态、删除确认对话，每组配文字标注；
- 不写死业务文案：计划名经 props 注入，通用占位文案；
- 所有色值从规格色板选取，禁止自创；间距遵循 8 点栅格；
- 样式仅用 Tailwind CSS 类表达，不引入组件库以外的依赖。
