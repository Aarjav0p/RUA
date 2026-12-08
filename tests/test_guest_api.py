import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

import UI.server as server_module
from memory.guest import GuestAccessStore


class FakeOwnerStore:
    def __init__(self) -> None:
        self.cleared = False

    def list_messages(self, limit: int = 80):
        return [
            {
                "id": 1,
                "role": "user",
                "content": "owner message",
                "thinking": None,
                "created_at": "2026-01-01T00:00:00+00:00",
            }
        ]

    def list_facts(self, limit: int = 100):
        return []

    def recent_messages(self, limit: int = 6, *, exclude_id=None):
        return []

    def latest_user_message(self):
        return (1, "owner message")

    def counts(self):
        return {"message_count": 1, "fact_count": 0}

    def clear_all(self) -> None:
        self.cleared = True


class FakeGuestStore:
    def __init__(self) -> None:
        self.created = []
        self.revoked = []
        self.live_hash = "hash-of-valid-guest"
        self.token_id = 5

    def hash_token(self, raw: str) -> str:
        return "hash-of-valid-guest" if raw == "rua_guest_valid" else "hash-of-other"

    def find_live_by_hash(self, token_hash: str):
        if token_hash != self.live_hash:
            return None
        return server_module.GuestToken(
            id=self.token_id,
            label="Bob",
            token="rua_guest_valid",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
            created_at=datetime.now(timezone.utc),
        )

    def create_token(self, label=None, ttl_minutes=30):
        self.created.append((label, ttl_minutes))
        return "rua_guest_new", server_module.GuestToken(
            id=9,
            label=label or "Guest",
            token="rua_guest_new",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            created_at=datetime.now(timezone.utc),
        )

    def list_tokens(self):
        return [
            server_module.GuestToken(
                id=9,
                label="Bob",
                token="rua_guest_new",
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
                created_at=datetime.now(timezone.utc),
            )
        ]

    def revoke(self, token_id: int) -> bool:
        self.revoked.append(token_id)
        return token_id == 9


class GuestApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.owner_store = FakeOwnerStore()
        self.guest_store = FakeGuestStore()
        patches = [
            mock.patch.object(server_module, "memory_store", self.owner_store),
            mock.patch.object(server_module, "guest_access_store", self.guest_store),
        ]
        for patch in patches:
            patch.start()
            self.addCleanup(patch.stop)
        environment = mock.patch.dict(
            os.environ, {"RUA_ACCESS_TOKEN": "owner-secret", "RUA_ENV": ""}
        )
        environment.start()
        self.addCleanup(environment.stop)
        self.client = server_module.create_app().test_client()

    def _owner(self):
        return {"X-RUA-Token": "owner-secret"}

    def _guest(self):
        return {"X-RUA-Token": "rua_guest_valid"}

    def test_owner_token_resolves_to_owner_role(self) -> None:
        response = self.client.get("/api/session", headers=self._owner())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["role"], "owner")

    def test_guest_token_resolves_to_guest_role(self) -> None:
        response = self.client.get("/api/session", headers=self._guest())

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(body["role"], "guest")
        self.assertEqual(body["label"], "Bob")
        self.assertIn("expires_at", body)
        self.assertGreater(body["remaining_seconds"], 0)

    def test_guest_cannot_read_owner_memory(self) -> None:
        response = self.client.get("/api/memory", headers=self._guest())

        self.assertEqual(response.status_code, 403)
        self.assertEqual(
            response.get_json()["error"], "Guest access is read-only."
        )

    def test_guest_cannot_clear_memory(self) -> None:
        response = self.client.delete("/api/memory", headers=self._guest())

        self.assertEqual(response.status_code, 403)
        self.assertFalse(self.owner_store.cleared)

    def test_guest_cannot_list_or_create_tokens(self) -> None:
        self.assertEqual(
            self.client.get("/api/tokens", headers=self._guest()).status_code, 403
        )
        self.assertEqual(
            self.client.post("/api/tokens", json={}, headers=self._guest()).status_code,
            403,
        )
        self.assertEqual(self.guest_store.created, [])

    def test_guest_messages_are_scoped_to_the_token(self) -> None:
        guest_memory = mock.Mock()
        guest_memory.store.list_messages.return_value = [
            {
                "id": 1,
                "role": "user",
                "content": "guest message",
                "thinking": None,
                "created_at": "2026-01-01T00:00:00+00:00",
            }
        ]
        with mock.patch.object(
            server_module, "build_guest_memory", return_value=guest_memory
        ):
            response = self.client.get("/api/messages", headers=self._guest())

        self.assertEqual(response.status_code, 200)
        body = response.get_json()
        self.assertEqual(
            [item["content"] for item in body["messages"]], ["guest message"]
        )

    def test_owner_can_create_list_and_revoke_tokens(self) -> None:
        created = self.client.post(
            "/api/tokens", json={"label": "Bob", "ttl_minutes": 60}, headers=self._owner()
        )
        self.assertEqual(created.status_code, 201)
        created_body = created.get_json()
        self.assertTrue(created_body["token"].startswith("rua_guest_"))
        self.assertEqual(created_body["record"]["label"], "Bob")

        listed = self.client.get("/api/tokens", headers=self._owner())
        self.assertEqual(listed.status_code, 200)
        tokens = listed.get_json()["tokens"]
        self.assertEqual(len(tokens), 1)
        self.assertEqual(tokens[0]["token"], "rua_guest_new")

        revoked = self.client.delete("/api/tokens/9", headers=self._owner())
        self.assertEqual(revoked.status_code, 200)
        self.assertTrue(revoked.get_json()["revoked"])

        missing = self.client.delete("/api/tokens/404", headers=self._owner())
        self.assertEqual(missing.status_code, 404)

    def test_create_token_rejects_invalid_ttl(self) -> None:
        for ttl in (0, 5000):
            response = self.client.post(
                "/api/tokens", json={"ttl_minutes": ttl}, headers=self._owner()
            )
            self.assertEqual(response.status_code, 400)

    def test_expired_guest_token_returns_401(self) -> None:
        response = self.client.get("/api/messages", headers={"X-RUA-Token": "rua_guest_gone"})

        self.assertEqual(response.status_code, 401)

    def test_health_hides_counts_from_guests(self) -> None:
        guest = self.client.get("/api/health", headers=self._guest())
        self.assertEqual(guest.status_code, 200)
        self.assertNotIn("message_count", guest.get_json())

        owner = self.client.get("/api/health", headers=self._owner())
        self.assertEqual(owner.get_json()["message_count"], 1)


if __name__ == "__main__":
    unittest.main()
