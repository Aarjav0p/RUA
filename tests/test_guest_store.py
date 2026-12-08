import os
import unittest
from pathlib import Path

from dotenv import load_dotenv

from memory.guest import GuestAccessStore, GuestMemoryStore
from memory.postgres_store import PostgresMemoryStore

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

DSN = os.getenv("RUA_TEST_DATABASE_URL")

# One store for the whole module: each PostgresMemoryStore owns a connection
# pool, and the Supabase session pooler caps total sessions.
_BASE_STORE = PostgresMemoryStore(DSN, 3) if DSN else None


class GuestAccessStoreTests(unittest.TestCase):
    def setUp(self) -> None:
        if not DSN:
            self.skipTest("set RUA_TEST_DATABASE_URL to run guest store tests")
        self.base_store = _BASE_STORE
        self.store = GuestAccessStore(self.base_store, 3)
        self.store.sweep(force=True)
        with self.base_store._session() as connection:
            connection.execute(
                "truncate table guest_facts, guest_messages, access_tokens "
                "restart identity cascade"
            )

    def tearDown(self) -> None:
        if DSN:
            with self.base_store._session() as connection:
                connection.execute(
                    "truncate table guest_facts, guest_messages, access_tokens "
                    "restart identity cascade"
                )

    def _expire(self, token_id: int) -> None:
        with self.base_store._session() as connection:
            connection.execute(
                "update access_tokens set expires_at = now() - interval '1 hour' "
                "where id = %s",
                (token_id,),
            )

    def test_create_token_returns_raw_and_stores_its_hash(self) -> None:
        raw, token = self.store.create_token(label="Bob", ttl_minutes=30)

        self.assertTrue(raw.startswith("rua_guest_"))
        self.assertEqual(len(raw), len("rua_guest_") + 32)
        self.assertEqual(token.label, "Bob")

        listed = self.store.list_tokens()
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0].label, "Bob")
        self.assertEqual(listed[0].token, raw)

        with self.base_store._session() as connection:
            stored_hash = connection.execute(
                "select token_hash from access_tokens where id = %s", (token.id,)
            ).fetchone()["token_hash"]
        self.assertEqual(stored_hash, GuestAccessStore.hash_token(raw))

    def test_find_live_by_hash_resolves_and_rejects_wrong_hash(self) -> None:
        raw, token = self.store.create_token(label="Ann")

        found = self.store.find_live_by_hash(GuestAccessStore.hash_token(raw))

        self.assertIsNotNone(found)
        self.assertEqual(found.id, token.id)
        self.assertIsNone(
            self.store.find_live_by_hash(GuestAccessStore.hash_token("rua_guest_bogus"))
        )

    def test_expired_token_is_not_live(self) -> None:
        raw, token = self.store.create_token(label="Old", ttl_minutes=1)
        self._expire(token.id)

        self.assertIsNone(self.store.find_live_by_hash(GuestAccessStore.hash_token(raw)))

    def test_revoke_deletes_token_and_cascades_messages(self) -> None:
        raw, token = self.store.create_token(label="Bob")
        guest_memory = GuestMemoryStore(self.base_store, token.id, 3)
        guest_memory.add_message("user", "hello")

        self.assertTrue(self.store.revoke(token.id))
        self.assertEqual(self.store.list_tokens(), [])
        with self.base_store._session() as connection:
            remaining = connection.execute(
                "select count(*) as count from guest_messages where token_id = %s",
                (token.id,),
            ).fetchone()["count"]
        self.assertEqual(remaining, 0)

    def test_sweep_removes_only_expired_tokens(self) -> None:
        self.store.create_token(label="Live")
        raw, expired = self.store.create_token(label="Expired")
        self._expire(expired.id)

        removed = self.store.sweep(force=True)

        self.assertEqual(removed, 1)
        labels = [token.label for token in self.store.list_tokens()]
        self.assertEqual(labels, ["Live"])
        self.assertIsNone(self.store.find_live_by_hash(GuestAccessStore.hash_token(raw)))

    def test_two_guests_can_hold_the_same_fact(self) -> None:
        _, first = self.store.create_token(label="First")
        _, second = self.store.create_token(label="Second")
        first_memory = GuestMemoryStore(self.base_store, first.id, 3)
        second_memory = GuestMemoryStore(self.base_store, second.id, 3)
        first_message = first_memory.add_message("user", "first")
        second_message = second_memory.add_message("user", "second")

        self.assertTrue(first_memory.add_fact("Likes tea.", [1, 0, 0], first_message))
        self.assertTrue(second_memory.add_fact("Likes tea.", [1, 0, 0], second_message))

    def test_guest_memory_is_scoped_to_its_token(self) -> None:
        _, first = self.store.create_token(label="First")
        _, second = self.store.create_token(label="Second")
        first_memory = GuestMemoryStore(self.base_store, first.id, 3)
        second_memory = GuestMemoryStore(self.base_store, second.id, 3)
        first_memory.add_message("user", "first message")
        second_memory.add_message("user", "second message")

        first_rows = first_memory.list_messages()
        second_rows = second_memory.list_messages()

        self.assertEqual([row["content"] for row in first_rows], ["first message"])
        self.assertEqual([row["content"] for row in second_rows], ["second message"])

    def test_owner_tables_are_untouched_by_guest_writes(self) -> None:
        with self.base_store._session() as connection:
            before = connection.execute(
                "select (select count(*) from messages) as m, "
                "(select count(*) from memory_facts) as f"
            ).fetchone()

        raw, token = self.store.create_token(label="Bob")
        guest_memory = GuestMemoryStore(self.base_store, token.id, 3)
        message_id = guest_memory.add_message("user", "guest text")
        guest_memory.add_fact("Likes tea.", [1, 0, 0], message_id)
        self.store.revoke(token.id)

        with self.base_store._session() as connection:
            after = connection.execute(
                "select (select count(*) from messages) as m, "
                "(select count(*) from memory_facts) as f"
            ).fetchone()
        self.assertEqual(before["m"], after["m"])
        self.assertEqual(before["f"], after["f"])


if __name__ == "__main__":
    unittest.main()
