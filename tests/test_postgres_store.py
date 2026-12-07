import os
import unittest
from pathlib import Path

from dotenv import load_dotenv

from memory.postgres_store import PostgresMemoryStore

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

DSN = os.getenv("RUA_TEST_DATABASE_URL")


class PostgresLazyInitTests(unittest.TestCase):
    def test_constructor_does_not_open_a_connection(self):
        store = PostgresMemoryStore("postgresql://rua:secret@127.0.0.1:1/rua", 3)
        self.assertEqual(store.embedding_dimensions, 3)


@unittest.skipUnless(DSN, "set RUA_TEST_DATABASE_URL to run Postgres store tests")
class PostgresStoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.store = PostgresMemoryStore(DSN, 3)
        self.addCleanup(self.store.close)
        with self.store._session() as connection:
            connection.execute("TRUNCATE messages, memory_facts RESTART IDENTITY CASCADE")

    def test_history_is_chronological_and_limited(self) -> None:
        self.store.add_message("user", "one")
        self.store.add_message("assistant", "two")
        self.store.add_message("user", "three")

        history = self.store.recent_messages(limit=2)

        self.assertEqual([message.content for message in history], ["two", "three"])

    def test_vector_search_returns_closest_fact_and_deduplicates(self) -> None:
        message_id = self.store.add_message("user", "I prefer dark mode")
        self.assertTrue(self.store.add_fact("User prefers dark mode.", [1, 0, 0], message_id))
        self.assertTrue(self.store.add_fact("User uses metric units.", [0, 1, 0], message_id))
        self.assertFalse(self.store.add_fact("user prefers dark mode.", [1, 0, 0], message_id))

        facts = self.store.search_facts([0.99, 0.01, 0], limit=1)

        self.assertEqual([fact.fact for fact in facts], ["User prefers dark mode."])

    def test_vector_search_can_exclude_current_message_facts(self) -> None:
        old_message = self.store.add_message("user", "I like coffee")
        current_message = self.store.add_message("user", "I like tea")
        self.store.add_fact("User likes coffee.", [0.9, 0.1, 0], old_message)
        self.store.add_fact("User likes tea.", [1, 0, 0], current_message)

        facts = self.store.search_facts(
            [1, 0, 0], limit=3, exclude_source_message_id=current_message
        )

        self.assertEqual([fact.fact for fact in facts], ["User likes coffee."])

    def test_stores_thinking(self) -> None:
        message_id = self.store.add_message(
            "assistant", "Final answer.", thinking="Step-by-step reasoning."
        )

        with self.store._session() as connection:
            row = connection.execute(
                "SELECT content, thinking FROM messages WHERE id = %s", (message_id,)
            ).fetchone()

        self.assertEqual(row["content"], "Final answer.")
        self.assertEqual(row["thinking"], "Step-by-step reasoning.")

    def test_list_messages_returns_newest_window_chronologically(self) -> None:
        self.store.add_message("user", "one")
        second = self.store.add_message("assistant", "two", thinking="why")
        self.store.add_message("user", "three")

        rows = self.store.list_messages(limit=2)

        self.assertEqual([row["content"] for row in rows], ["two", "three"])
        self.assertEqual(rows[0]["id"], second)
        self.assertEqual(rows[0]["thinking"], "why")
        self.assertIsInstance(rows[0]["created_at"], str)
        self.assertEqual(
            set(rows[0]), {"id", "role", "content", "thinking", "created_at"}
        )

    def test_list_facts_returns_newest_first(self) -> None:
        message_id = self.store.add_message("user", "facts")
        self.store.add_fact("Likes tea.", [1, 0, 0], message_id)
        self.store.add_fact("Likes coffee.", [0, 1, 0], message_id)

        rows = self.store.list_facts(limit=1)

        self.assertEqual([row["fact"] for row in rows], ["Likes coffee."])
        self.assertEqual(
            set(rows[0]), {"id", "fact", "source_message_id", "created_at"}
        )

    def test_latest_user_message_ignores_assistant_rows(self) -> None:
        user_id = self.store.add_message("user", "hello")
        self.store.add_message("assistant", "hi sir")

        self.assertEqual(self.store.latest_user_message(), (user_id, "hello"))

    def test_counts_reports_messages_and_facts(self) -> None:
        message_id = self.store.add_message("user", "hello")
        self.store.add_fact("Likes tea.", [1, 0, 0], message_id)

        self.assertEqual(
            self.store.counts(), {"message_count": 1, "fact_count": 1}
        )


if __name__ == "__main__":
    unittest.main()
