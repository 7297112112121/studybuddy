"""简答批改路由注册回归测试(FIX-5):POST /grading 必须经 HTTP 层可达。"""

from app import app


def test_grading_route_is_registered():
    """应用装配后 OpenAPI 必须暴露 POST /grading(批改端点经 HTTP 暴露)。"""
    paths = app.openapi().get("paths", {})

    assert "/grading" in paths
    assert "post" in paths["/grading"]