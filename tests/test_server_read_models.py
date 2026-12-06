import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")

import UI.server as server_module
from memory import MemoryStore


class ServerReadModelTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_directory = tempfile.TemporaryDirectory()
        self.store = MemoryStore(
            Path(self.temp_directory.name) / "server.db", embedding_dimensions=3
        )
        self.store.add_message("user", "hello")
        self.store.add_message("assistant", "hi sir", thinking="reasoned")
        environment = mock.patch.dict(os.environ, {"RUA_ACCESS_TOKEN": ""})
        environment.start()
        self.addCleanup(environment.stop)
        store_patch = mock.patch.object(server_module, "memory_store", self.store)
        store_patch.start()
        self.addCleanup(store_patch.stop)
        self.client = server_module.create_app().test_client()

    def tearDown(self) -> None:
        self.temp_directory.cleanup()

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
