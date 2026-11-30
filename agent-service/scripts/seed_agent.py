"""种子脚本：向运行中的 agent-service 种 credential/agent/session（平台记录
入库持久，服务重启不丢，重复执行会多建）。

用法（先起服 uvicorn app:app）：
  set -a; source ../.env; set +a
  .venv/Scripts/python.exe scripts/seed_agent.py

鉴权面：平台端点经鉴权覆盖依赖要求真实 better-auth 会话，脚本自行
登录测试账号取 Cookie（凭据走环境变量，默认本地测试账号）。
"""

import json
import os
import sys

import httpx

AGENT_SERVICE_URL = os.environ.get("AGENT_SERVICE_URL", "http://127.0.0.1:8000")
NEXT_BASE_URL = os.environ.get("NEXT_BASE_URL", "http://127.0.0.1:3000")
TEST_USER = os.environ.get("STB_TEST_USER", "aitest01")
TEST_PASSWORD = os.environ.get("STB_TEST_PASSWORD", "Aitest2026")
MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-flash")

SYSTEM_PROMPT = (
    "角色：大学生生活学习伙伴\n"
    "目标：协助大学生安排学习工作生活，提供日程安排建议，学习方法指导，"
    "生活问题解答，心理健康支持等。\n"
    "约束：\n"
    "1. 仅提供建议和信息，不能替代专业意见。\n"
    "2. 遵守隐私和数据保护原则，不收集或存储用户个人信息。\n"
    "3. 遵守法律法规，不提供违法或有害内容，如赌博、毒品、暴力等。"
)


def _die(response: httpx.Response, step: str) -> None:
    print(f"{step} 失败 [{response.status_code}]: {response.text[:400]}")
    sys.exit(1)


def main() -> None:
    api_key = os.environ.get("DEEPSEEK_API_KEY")
    if not api_key:
        sys.exit("DEEPSEEK_API_KEY 未设置（先 source ../.env）")

    with httpx.Client(timeout=30.0) as client:
        # 0) 登录取会话 Cookie（平台端点要求真实用户会话）
        r = client.post(
            f"{NEXT_BASE_URL}/api/auth/sign-in/username",
            json={"username": TEST_USER, "password": TEST_PASSWORD},
        )
        if r.status_code != 200:
            _die(r, "Next 登录")
        cookie = r.headers.get("set-cookie", "")
        user_id = r.json().get("user", {}).get("id")
        if not cookie or not user_id:
            sys.exit("登录响应缺 set-cookie 或 user.id")
        headers = {"cookie": cookie, "x-user-id": user_id}

        # 1) 凭据（DeepSeek key 入框架加密存储）
        r = client.post(
            f"{AGENT_SERVICE_URL}/credential/",
            headers=headers,
            json={"data": {
                "type": "deepseek_credential",
                "name": "deepseek-pilot",
                "api_key": api_key,
            }},
        )
        if not r.is_success:
            _die(r, "credential")
        credential_id = r.json()["credential_id"]

        # 2) agent（系统提示词随记录入库）
        r = client.post(
            f"{AGENT_SERVICE_URL}/agent/",
            headers=headers,
            json={"name": "student-buddy", "system_prompt": SYSTEM_PROMPT},
        )
        if not r.is_success:
            _die(r, "agent")
        agent = r.json()
        agent_id = agent.get("id") or agent.get("agent_id")

        # 3) session（绑定 agent 与模型配置）
        r = client.post(
            f"{AGENT_SERVICE_URL}/sessions/",
            headers=headers,
            json={
                "agent_id": agent_id,
                "chat_model_config": {
                    "type": "deepseek_credential",
                    "credential_id": credential_id,
                    "model": MODEL,
                    "model_class": "",
                    "parameters": {},
                },
            },
        )
        if not r.is_success:
            _die(r, "sessions")
        session = r.json()
        session_id = session.get("id") or session.get("session_id")

        print(json.dumps({
            "user_id": user_id,
            "credential_id": credential_id,
            "agent_id": agent_id,
            "session_id": session_id,
        }, ensure_ascii=False))


if __name__ == "__main__":
    main()
