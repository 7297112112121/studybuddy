# 核心实现设计方案:AXY-47 错题统计

> 代码即设计的设计交接件:数据流向/模块分工/调用链/错误传播。详细契约与测试以代码为准。

## 1. 数据流向

写入侧(上游 45/46 已有,零改动):practice answer 判定 wrong、grade 批改 partial/wrong 时,与业务操作同事务逐次插入 practice_wrong_record(作答时点快照;主观额外 key_points/ai_result/missed_key_points)。

读侧(本故事新增,纯读):

```
practice_wrong_record(强制 user_id 过滤)
  → queries.listWrongRecords(userId, page)        清单分页,created_at 降序
  → queries.aggregateWrongByChapter(userId)       章节计数:计数降序,同数章节文本字典序(BR-02/BR-03)
    → GET /api/practice/wrong-records | /wrong-stats(端点壳,contract 切面会话绑定)
      → requests.ts(响应按 wire 契约复验)→ wrong-book-store → 页面回显
```

## 2. 模块分工

| 模块 | 落点 | 职责 |
| --- | --- | --- |
| wire 契约 | src/feature/practice/validation.ts(扩展) | 错题清单 DTO(快照字段+主观三列可空)、分页参数、分布视图;既有契约零改动 |
| 查询 | src/feature/practice/application/usecases/queries.ts(扩展) | 两个只读查询;计数口径与稳定排序固化于此 |
| 端点壳 | src/app/api/practice/wrong-records/route.ts、wrong-stats/route.ts(新建) | GET 壳,经 contract 切面(BR-01 会话绑定) |
| 词汇 | src/config/routes.ts(扩展) | practiceWrongRecords / practiceWrongStats / practiceWrongBook(页) |
| 页面壳 | src/app/(app)/wrong-book/page.tsx(新建) | 薄壳,渲染 presentation |
| 前端编排 | src/feature/practice/presentation/(扩展) | WrongBookClient(分布+清单两区块);wrong-book-store.ts(独立于作答 store);requests.ts 扩两个 fetch |
| 组件蓝本 | studybuddyui 草稿条目 | wrong-book-page-layout(布局 4:8)/wrong-answer-review-card(回看卡,折叠展开+动画规格) |
| 入口 | 练习页内「错题本」跳转(C-1=A 裁决) | practice 页加链接 |

## 3. 调用链

- 后端:GET /api/practice/wrong-records?page=1 → contract 切面(会话身份)→ queries.listWrongRecords → db.select(practiceWrongRecord).where(userId).orderBy(desc(created_at)).limit(20).offset((page-1)*20) → wire 复验 → 200。
- 前端:进页 → wrong-book-store.load()(并发清单+分布)→ 分页/重试事件 → requests → store 更新 → 分布列表 + 回看卡列表渲染。

## 4. 错误传播

| 失败 | 路径 | 终点 |
| --- | --- | --- |
| 参数校验失败 | wire → 400 | 请求层抛错 → store.error → 失败态+重试 |
| 未登录/越权 | 会话关卡 → 401/403 | 既有未登录呈现惯例 → 失败态 |
| 数据库异常 | usecases 抛 → 500 | store.error → 区块内重试(AC-5) |
| 无数据 | 200 空清单/零分布 | 空态「暂无错题」(AC-4) |

## 5. 设计边界

分布列表纯展示,点击章节不筛选清单(非目标);分页 pageSize=20(TR-03);零新表零迁移(D-03);分布与清单共用空态/失败态呈现于内容行整体。
