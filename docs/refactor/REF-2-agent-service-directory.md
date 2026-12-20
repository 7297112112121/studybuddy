# REFACTOR:agent-service 代码目录规范化

- 编号:REF-2;日期:2026-12-21;路线:code_refactor 裁决(大半径:移动接口契约文件 grading.py 与权限模型文件 access_policy.py)

## 动机

根目录平铺 11 个 .py,装配、运行时扩展、事件桥、记忆域、端点与一次性脚本混放;事件发布私有函数跨模块复用;规则文档滞后于实装。

## 目标结构

```
agent-service/
├─ app.py
├─ runtime/{agent,access_policy,storage}.py
├─ events/{publish,calendar,plan,classroom,quiz}.py
├─ memory/agent_memory.py
├─ endpoints/grading.py
├─ scripts/cleanup_legacy_agents.py
├─ adapters/  tool/  tests/
```

## 重构清单

1. 基线验证:agent-service 定向 pytest 全绿。
2. 新建 runtime/、events/、memory/、endpoints/、scripts/ 包,迁移对应文件并补 `__init__.py`。
3. `_publish_session_event` 收敛到 `events/publish.py`,四域事件桥统一引用。
4. 更新 app.py、tool/server_*.py、tests 的 import 路径。
5. 更新 pyproject.toml wheel packages 与 `.agents/rules/代码目录.md`。
6. 终态复跑定向 pytest 全绿。

## 基线证据

- 命令:`cd agent-service && ./.venv/Scripts/python.exe -m pytest -q`
- 结果:`179 passed in 14.87s`(master cd762f3d)

## 行为不变边界

对外不变:`uvicorn app:app` 入口、HTTP 端点路径与回执、工具 key/描述/入参、事件名与载荷形、环境变量名、会话凭据 holder 语义、测试断言语义。

## 行为等价说明

- 仅目录位置、import 路径与私有函数归属变化;
- `_publish_session_event` 实现逐字迁移至 `events/publish.py`,四域桥发布语义不变;
- 测试仅改 import / monkeypatch 目标,不断言改语义;
- 终态定向 pytest 结果:`179 passed in 9.22s`(refactor/REF-2-agent-service-directory 树)。