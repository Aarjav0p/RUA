import os
import unittest
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

import UI.server as server_module
from memory import HistoryMessage


class FakeStore:
    def __init__(self) -> None:
        self.clear_calls = 0
        self.rows = [
            {
                "id": 1,
                "role": "user",
                "content": "hello",
                "thinking": None,
                "created_at": "2026-01-01T00:00:00+00:00",
            },
            {
                "id": 2,
                "role": "assistant",
                "content": "hi sir",
                "thinking": "reasoned",
                "created_at": "2026-01-01T00:00:01+00:00",
            },
        ]

    def list_messages(self, limit: int = 80):
        return self.rows[-limit:]

    def list_facts(self, limit: int = 100):
        return []

    def recent_messages(self, limit: int = 6, *, exclude_id=None):
        return [HistoryMessage("user", "hello"), HistoryMessage("assistant", "hi sir")]

    def latest_user_message(self):
        return (1, "hello")

    def counts(self):
        return {"message_count": 2, "fact_count": 0}

    def clear_all(self):
        self.clear_calls += 1


class ServerReadModelTests(unittest.TestCase):
    def setUp(self) -> None:
        environment = mock.patch.dict(
            os.environ, {"RUA_ACCESS_TOKEN": "", "RUA_ENV": ""}
        )
        environment.start()
        self.addCleanup(environment.stop)
        self.store = FakeStore()
        store_patch = mock.patch.object(server_module, "memory_store", self.store)
        store_patch.start()
        self.addCleanup(store_patch.stop)
        self.client = server_module.create_app().test_client()

    def test_messages_endpoint_returns_store_rows(self) -> None:
        response = self.client.get("/api/messages?limit=10")

        self.assertEqual(response.status_code, 200)
        messages = response.get_json()["messages"]
        self.assertEqual([item["content"] for item in messages], ["hello", "hi sir"])
        self.assertEqual(messages[1]["thinking"], "reasoned")

    def test_memory_endpoint_returns_facts_and_history(self) -> None:
        response = self.client.get("/api/memory")

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["facts"], [])
        self.assertEqual(
            [item["content"] for item in body["recent_history"]],
            ["hello", "hi sir"],
        )

    def test_health_is_200_and_online_when_counts_succeed(self) -> None:
        response = self.client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["status"], "online")
        self.assertEqual(body["message_count"], 2)
        self.assertEqual(body["fact_count"], 0)

    def test_delete_memory_clears_the_store(self) -> None:
        response = self.client.delete("/api/memory")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"cleared": True})
        self.assertEqual(self.store.clear_calls, 1)

    def test_delete_memory_reports_a_store_failure(self) -> None:
        class BrokenStore:
            def clear_all(self):
                raise RuntimeError("database unreachable")

        with mock.patch.object(server_module, "memory_store", BrokenStore()):
            response = self.client.delete("/api/memory")

        self.assertEqual(response.status_code, 500)
        self.assertEqual(
            response.get_json(), {"error": "Could not clear memory."}
        )

    def test_health_is_200_and_offline_when_store_fails(self) -> None:
        class BrokenStore:
            def counts(self):
                raise RuntimeError("database unreachable")

        with mock.patch.object(server_module, "memory_store", BrokenStore()):
            response = self.client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["status"], "offline")
        self.assertEqual(body["message_count"], 0)
        self.assertEqual(body["fact_count"], 0)


if __name__ == "__main__":
    unittest.main()
