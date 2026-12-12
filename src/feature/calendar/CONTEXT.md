# calendar 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/calendar/validation.ts`;端点清单(客户端发起,`src/feature/calendar/requests.ts`):
  - GET `/api/calendar/entries?week={周一锚}` —— 读条目集合,载荷经 `calendarEntryViewsSchema` 复验
  - POST `/api/calendar/entries` —— 新增条目,入参 `calendarEntryInputSchema`,成功无载荷
  - PUT `/api/calendar/entries/{id}` —— 更新条目(id 经 `apiCalendarEntry` encodeURIComponent 构造)
  - DELETE `/api/calendar/entries/{id}` —— 删除条目
  - 界限要点:时刻一律 "HH:MM"(`TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/`,分钟粒度);日期为字面 "YYYY-MM-DD" 且须真实存在(拒收 2026-02-30);week 参数必须为合法日期且确为周一;月度查询 view=month&month=YYYY-MM,year 1~9999、month 1~12(产品口径,非 JS Date 0~11);标题 1~50 字、内容 ≤2000 字可空(后端兜底,UI 已 maxLength 挡第一道);endTime 有值则 startTime 必须有值且 endTime > startTime("HH:MM" 零填充字符串直接比较)
- 数据表:`calendar_entry`(唯一实体,无状态字段,创建即存在删除即消失;索引 calendar_entry_user_date on (userId, entryDate));表结构属主 `src/feature/calendar/infrastructure/db/calendar-schema.ts`
- 错误码:无独立错误码文件;字段级错误为 i18n messageKey(如 calendar.error.invalidDate/titleRequired/titleTooLong/contentTooLong/invalidTime/endTimeAfterStart),由 `calendarEntryInputSchema` 直接承载;统一接口公共错误码见 `src/config/error.ts`
- 本域特有纪律与技术债:
  - ADR-0033 客户端数据层 store 居中 + 统一 HTTP 接口(不引 TanStack Query/SWR,错误判别联合不抛裸异常)
  - 读端点视图 `calendarEntryViewSchema` 只描述 wire 现状,不复用请求侧字段规则(如标题上限),避免历史数据被读路径误杀
  - 校验层周一判定自实现(不经 service 的 weekStartFor),避免校验层↔service 成环
- 未决项:未发现
- 页面路由:`ROUTES.calendar = "/calendar"`;URL 周参数缺省/非法静默回退今天所在周,不报错(`presentation/routes.ts`);导航链接 /calendar?week={周一}
