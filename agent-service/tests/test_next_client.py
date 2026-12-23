"""内网 client 通用切面单测(FIX-17,桩面=httpx.AsyncClient,不真实联网):
回环数据面不受本机代理环境/系统代理影响。"""

from adapters import next_client


class FakeResponse:
    def __init__(self, payload):
        self._payload = payload

    def json(self):
        return self._payload


class FakeAsyncClient:
    def __init__(self, **kwargs):
        self.init_kwargs = kwargs

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return False

    async def get(self, url, *, params=None, headers=None):
        return FakeResponse({"ok": True, "data": {"ownerIds": ["u1"]}})


async def test_fetch_ok_data_service_disables_env_proxy(monkeypatch):
    created: list[FakeAsyncClient] = []

    def factory(**kwargs):
        client = FakeAsyncClient(**kwargs)
        created.append(client)
        return client

    monkeypatch.setattr(next_client.httpx, "AsyncClient", factory)

    data = await next_client.fetch_ok_data_service("/api/internal/agent-owners")

    assert data == {"ownerIds": ["u1"]}
    assert created[0].init_kwargs.get("trust_env") is False
