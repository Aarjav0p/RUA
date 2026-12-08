import os
import unittest
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

import UI.server as server_module


class FakeStore:
    def list_messages(self, limit: int = 80):
        return [
            {
                "id": 1,
                "role": "user",
                "content": "hello",
                "thinking": None,
                "created_at": "2026-01-01T00:00:00+00:00",
            }
        ]

    def list_facts(self, limit: int = 100):
        return []

    def recent_messages(self, limit: int = 6, *, exclude_id=None):
        return []

    def latest_user_message(self):
        return (1, "hello")

    def counts(self):
        return {"message_count": 1, "fact_count": 0}


class FakeGuestAccessStore:
    """No guest tokens resolve, so every non-owner token is unauthorized."""

    @staticmethod
    def hash_token(raw: str) -> str:
        return "hash-of-unknown-token"

    def find_live_by_hash(self, token_hash: str):
        return None


class AuthTests(unittest.TestCase):
    def setUp(self) -> None:
        store_patch = mock.patch.object(server_module, "memory_store", FakeStore())
        store_patch.start()
        self.addCleanup(store_patch.stop)
        guest_patch = mock.patch.object(
            server_module, "guest_access_store", FakeGuestAccessStore()
        )
        guest_patch.start()
        self.addCleanup(guest_patch.stop)

    def _client(self, **environment: str):
        env = mock.patch.dict(os.environ, environment)
        env.start()
        self.addCleanup(env.stop)
        return server_module.create_app().test_client()

    def test_local_without_token_is_open(self):
        client = self._client(RUA_ACCESS_TOKEN="", RUA_ENV="")

        self.assertEqual(client.get("/api/messages").status_code, 200)

    def test_token_is_required_when_configured(self):
        client = self._client(RUA_ACCESS_TOKEN="secret", RUA_ENV="")

        self.assertEqual(client.get("/api/messages").status_code, 401)
        self.assertEqual(
            client.get("/api/messages", headers={"X-RUA-Token": "wrong"}).status_code,
            401,
        )
        self.assertEqual(
            client.get("/api/messages", headers={"X-RUA-Token": "secret"}).status_code,
            200,
        )

    def test_token_is_not_accepted_in_the_query_string(self):
        client = self._client(RUA_ACCESS_TOKEN="secret", RUA_ENV="")

        self.assertEqual(
            client.get("/api/messages?token=secret").status_code, 401
        )

    def test_production_without_a_token_fails_closed(self):
        client = self._client(RUA_ACCESS_TOKEN="", RUA_ENV="production")

        response = client.get("/api/messages")

        self.assertEqual(response.status_code, 503)
        self.assertIn("RUA_ACCESS_TOKEN", response.get_json()["error"])

    def test_health_is_public_and_hides_counts_without_a_token(self):
        client = self._client(RUA_ACCESS_TOKEN="secret", RUA_ENV="production")

        response = client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["status"], "online")
        self.assertNotIn("message_count", body)

        authorized = client.get("/api/health", headers={"X-RUA-Token": "secret"})
        self.assertEqual(authorized.get_json()["message_count"], 1)


if __name__ == "__main__":
    unittest.main()
