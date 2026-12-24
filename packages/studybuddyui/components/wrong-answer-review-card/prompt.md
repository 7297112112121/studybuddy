【角色】你是资深前端工程师,技术栈固定为 React + Tailwind CSS + TypeScript。

【任务】构建「错题回看卡」组件(Wrong Answer Review Card):错题本清单中的只读回看卡,折叠展开型——收起态一行题干摘要,点击头部行展开对照详情;产出含全状态陈列的组件本体。

【设计规格】
1. 容器:白底卡片,圆角 12px(rounded-xl),边框 #EEF0F5,静止阴影 `0 1px 2px rgba(0,0,0,0.05)`;内边距 M 档 24px / S 档 16px。
2. 头部行:题型徽标(客观题=紫 #5B5BD6/10 底紫字,主观题同款)、章节文本、时间文本(text-xs #9A9AB0),右端判定徽标+箭头;判定徽标两值——答错(#F53F3F/10 底红字)、未答全(#FF7D00/10 底橙字),均为 4px 小圆角胶囊。
3. 收起态:题干单行截断省略(font-medium #1A1A2E)。
4. 展开态·客观:选项对照列表,每项 8px 圆角边框行——我的作答红(#F53F3F/60 边框 + /10 底),正确答案绿(#00B42A/60 + /10),其余项灰边框;行尾「我的作答」「正确答案」小标注。
5. 展开态·主观:四个区块纵排,间距 16px——我的作答(红块)、正确答案要点(绿块)、AI 判定(橙块,标题「AI 判定:未答全」)、未答上要点(disc 列表)。
6. 动画:
   - 详情展开:grid-template-rows 0fr→1fr + 内容 opacity 0→1,250ms ease-out;
   - 详情收起:反向 1fr→0fr,opacity 1→0,200ms ease-in;
   - 箭头:rotate(0)→rotate(180deg),250ms ease-out,与展开同值;
   - Hover:阴影加深至 `0 2px 8px rgba(0,0,0,0.08)` + 上移 2px,150ms ease-out;
   - Active:scale 0.98,100ms;
   - prefers-reduced-motion:全部过渡改为直接切换(motion-reduce)。
7. 可访问性:卡片 role="button"、tabIndex 0、aria-expanded;Enter/Space 触发展开;键盘聚焦 2px 紫色外框(#5B5BD6);状态不只靠动画——箭头方向与内容可见性同步变化。

【约束】
- 展开动画只用 grid-template-rows 与 opacity,禁止动画 height/width/逐帧布局属性。
- Disabled 态:整体 opacity 0.4、cursor not-allowed、不响应悬浮与点击、无 aria-expanded。
- 文字超长:收起态单行截断省略,展开态完整换行。
- 全部文案为通用占位,禁止写死业务数据;组件自包含,不导入工作区内其他条目。
- 陈列区结构:交互演示(客观/主观各一,可交互)+ 状态陈列组(Hover/Active/Disabled/展开态·主观/紧凑 S 档/长题干截断),每组配状态名标注。
