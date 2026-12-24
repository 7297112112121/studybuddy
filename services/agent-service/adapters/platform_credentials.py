"""平台凭据引用半边：模型配置关联凭据的引用清单反查（跨属主共享策略
消费）。

传输经内网 client 服务级通用形（next_client，令牌鉴权），本文件只持端点
与载荷形知识，不发 HTTP；取数失败（LOAD_FAILED）上抛由调用方分臂。
"""

from typing import Any

from adapters.next_client import InternalApiError, fetch_ok_data_service

_PLATFORM_CREDENTIALS_PATH = "/api/internal/platform-credentials"


async def fetch_platform_credential_refs() -> list[tuple[str, str]]:
    """GET /api/internal/platform-credentials：返回平台模型配置关联的
    (owner_id, credential_id) 引用清单；载荷形断言不过按 LOAD_FAILED
    归一。"""
    data: Any = await fetch_ok_data_service(_PLATFORM_CREDENTIALS_PATH)
    refs = data.get("refs") if isinstance(data, dict) else None
    if not isinstance(refs, list):
        raise InternalApiError("LOAD_FAILED") from None
    pairs: list[tuple[str, str]] = []
    for ref in refs:
        if not isinstance(ref, dict):
            raise InternalApiError("LOAD_FAILED") from None
        owner_id = ref.get("ownerId")
        credential_id = ref.get("credentialId")
        if not (
            isinstance(owner_id, str)
            and owner_id != ""
            and isinstance(credential_id, str)
            and credential_id != ""
        ):
            raise InternalApiError("LOAD_FAILED") from None
        pairs.append((owner_id, credential_id))
    return pairs
