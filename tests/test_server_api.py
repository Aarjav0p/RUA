import json
import os
import unittest
from pathlib import Path
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-nvidia-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

import UI.server as server
from core.llm import LLMResponse, LLMStreamEvent
from memory.store import HistoryMessage, MemoryFact
from plugins.tools import current_client_context

ROOT = Path(__file__).resolve().parents[1]


class FakeMemoryStore:
    def __init__(self) -> None:
        self.messages: list[dict] = [
            {
                "id": 1,
                "role": "user",
                "content": "Remind me to finish the launch brief.",
                "thinking": None,
                "created_at": "2026-12-13T10:00:00+00:00",
            },
            {
                "id": 2,
                "role": "assistant",
                "content": "Noted, sir.",
                "thinking": "Store priority item.",
                "created_at": "2026-12-13T10:00:02+00:00",
            },
        ]
        self.facts: list[dict] = [
            {
                "id": 1,
                "fact": "Owner prioritizes the launch brief.",
                "source_message_id": 1,
                "created_at": "2026-12-13T10:00:01+00:00",
            }
        ]

    def add_message(self, role: str, content: str, *, thinking: str | None = None) -> int:
        next_id = len(self.messages) + 1
        self.messages.append(
            {
                "id": next_id,
                "role": role,
                "content": content,
                "thinking": thinking,
                "created_at": "2026-12-13T10:05:00+00:00",
            }
        )
        return next_id

    def recent_messages(self, limit: int = 6, *, exclude_id: int | None = None):
        filtered = [m for m in self.messages if m["id"] != exclude_id]
        return [HistoryMessage(m["role"], m["content"]) for m in filtered[-limit:]]

    def add_fact(self, fact: str, embedding, source_message_id: int) -> bool:
        return True

    def search_facts(self, query_embedding, limit: int = 3, *, exclude_source_message_id: int | None = None):
        return [MemoryFact(1, "Owner prioritizes the launch brief.", 0.1234)][:limit]

    def list_messages(self, limit: int = 80):
        return list(self.messages[-limit:])

    def list_facts(self, limit: int = 100):
        return list(reversed(self.facts[-limit:]))

    def latest_user_message(self):
        for m in reversed(self.messages):
            if m["role"] == "user":
                return (m["id"], m["content"])
        return (None, None)

    def counts(self):
        return {"message_count": len(self.messages), "fact_count": len(self.facts)}

    def clear_all(self) -> None:
        self.messages.clear()
        self.facts.clear()


class ServerApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.fake_store = FakeMemoryStore()
        self.app = server.create_app()
        self.client = self.app.test_client()

        with server._state_lock:
            server._server_state["last_prompt"] = None
            server._server_state["last_retrieved_facts"] = []
            server._server_state["last_retrieval_error"] = None
            server._server_state["latencies"] = []
            server._server_state["turn_tokens"] = []
            server._server_state["session_messages"] = 0
            server._server_state["session_tokens"] = 0

        self._patches = [
            mock.patch.object(server, "memory_store", self.fake_store),
            mock.patch.object(
                server.conversation_memory, "_embed", return_value=[0.1] * 2048
            ),
            mock.patch.dict(os.environ, {"RUA_ACCESS_TOKEN": ""}, clear=False),
        ]
        for patcher in self._patches:
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_health_and_dashboard_read_from_memory_store(self) -> None:
        health_resp = self.client.get("/api/health")
        self.assertEqual(health_resp.status_code, 200)
        health = health_resp.get_json()
        self.assertEqual(health["status"], "online")
        self.assertEqual(health["message_count"], 2)
        self.assertEqual(health["fact_count"], 1)

        dash_resp = self.client.get("/api/dashboard")
        self.assertEqual(dash_resp.status_code, 200)
        dash = dash_resp.get_json()
        self.assertEqual(len(dash["messages"]), 2)
        self.assertEqual(dash["messages"][1]["reasoning"], "Store priority item.")
        self.assertEqual(dash["memory"]["factCount"], 1)
        self.assertTrue(dash["settings"]["postgresOnline"])

    def test_access_token_enforced_when_configured(self) -> None:
        with mock.patch.dict(os.environ, {"RUA_ACCESS_TOKEN": "top-secret"}):
            unauth = self.client.get("/api/dashboard")
            self.assertEqual(unauth.status_code, 401)
            self.assertTrue(unauth.get_json()["auth_required"])

            health = self.client.get("/api/health").get_json()
            self.assertTrue(health["auth_required"])
            self.assertFalse(health["authenticated"])

            authed = self.client.get(
                "/api/dashboard", headers={"X-RUA-Token": "top-secret"}
            )
            self.assertEqual(authed.status_code, 200)

    def test_chat_stream_emits_sse_and_records_telemetry(self) -> None:
        def fake_stream(prompt: str):
            self.fake_store.add_message("user", prompt)
            yield LLMStreamEvent(kind="thinking", delta="Evaluating priorities.")
            yield LLMStreamEvent(kind="content", delta="All clear, sir.")
            self.fake_store.add_message(
                "assistant", "All clear, sir.", thinking="Evaluating priorities."
            )
            yield LLMStreamEvent(
                kind="done",
                response=LLMResponse(
                    content="All clear, sir.", thinking="Evaluating priorities."
                ),
            )

        with mock.patch.object(server, "stream_llm", fake_stream):
            resp = self.client.post("/api/chat/stream", json={"message": "Status?"})

        self.assertEqual(resp.status_code, 200)
        body = resp.get_data(as_text=True)
        self.assertIn("event: thinking\n", body)
        self.assertIn("event: content\n", body)
        self.assertIn("event: done\n", body)

        dash = self.client.get("/api/dashboard").get_json()
        self.assertEqual(dash["session"]["messageCount"], 4)
        self.assertGreater(dash["session"]["averageLatencySeconds"], 0)
        self.assertEqual(len(dash["memory"]["retrievedFacts"]), 1)

    def test_chat_stream_binds_client_context_from_request(self) -> None:
        observed: list = []

        def fake_stream(prompt: str):
            observed.append(current_client_context())
            yield LLMStreamEvent(
                kind="done",
                response=LLMResponse(content=f"Echo: {prompt}", thinking=None),
            )

        with mock.patch.object(server, "stream_llm", fake_stream):
            resp = self.client.post(
                "/api/chat/stream",
                json={
                    "message": "Where am I?",
                    "clientContext": {
                        "timezone": "Asia/Kolkata",
                        "locale": "en-IN",
                        "geolocation": {
                            "status": "granted",
                            "latitude": 26.9124,
                            "longitude": 75.7873,
                            "accuracyMeters": 120,
                        },
                    },
                },
            )

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(observed), 1)
        ctx = observed[0]
        self.assertIsNotNone(ctx)
        self.assertEqual(ctx.timezone, "Asia/Kolkata")
        self.assertEqual(ctx.geolocation_status, "granted")
        self.assertAlmostEqual(ctx.latitude, 26.9124)
        self.assertAlmostEqual(ctx.longitude, 75.7873)

    def test_empty_chat_message_rejected_and_clear_memory_works(self) -> None:
        bad = self.client.post("/api/chat/stream", json={"message": "   "})
        self.assertEqual(bad.status_code, 400)

        cleared = self.client.delete("/api/memory")
        self.assertEqual(cleared.status_code, 200)
        self.assertEqual(self.fake_store.counts()["message_count"], 0)

    def test_no_shutdown_endpoint_and_deploy_files_valid(self) -> None:
        self.assertEqual(self.client.post("/api/shutdown").status_code, 404)

        req_bytes = (ROOT / "requirements.txt").read_bytes()
        self.assertFalse(req_bytes.startswith(b"\xef\xbb\xbf"))
        req_text = req_bytes.decode("utf-8")
        for pkg in ("openai", "python-dotenv", "flask", "gunicorn", "psycopg", "context.dev"):
            self.assertIn(pkg, req_text)

        render_yaml = (ROOT / "render.yaml").read_text(encoding="utf-8")
        self.assertIn("gunicorn wsgi:app", render_yaml)
        self.assertIn("npm run build", render_yaml)

        import wsgi

        self.assertIsNotNone(wsgi.app)


if __name__ == "__main__":
    unittest.main()
