"""Cookie 透传 holder：键 user_id，值凭据 dict（活引用）。

鉴权覆盖依赖每请求刷新（会话令牌透传裁决落点）；extra_agent_tools
工厂取同一 dict 注入工具闭包，刷新即工具侧生效。进程内存态随进程
生命周期，试点不做淘汰。
"""

USER_CREDENTIALS: dict[str, dict[str, str]] = {}


def holder_for(user_id: str) -> dict[str, str]:
    """取（或建）该用户的凭据 holder：同一 dict 引用，写读共享。"""
    return USER_CREDENTIALS.setdefault(user_id, {})
