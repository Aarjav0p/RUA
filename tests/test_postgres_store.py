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
        with self.store._session() as connection:
            connection.execute("TRUNCATE messages, memory_facts RESTART IDENTITY CASCADE")

    def test_messages_round_trip_and_read_models(self):
        user_id = self.store.add_message("user", "one")
        self.store.add_message("assistant", "two", thinking="why")

        rows = self.store.list_messages(limit=2)

        self.assertEqual([row["content"] for row in rows], ["one", "two"])
        self.assertEqual(rows[1]["thinking"], "why")
        self.assertEqual(self.store.latest_user_message(), (user_id, "one"))
        self.assertEqual(self.store.counts(), {"message_count": 2, "fact_count": 0})

    def test_facts_dedup_case_insensitively_and_search(self):
        message_id = self.store.add_message("user", "facts")
        self.assertTrue(self.store.add_fact("User likes tea.", [1, 0, 0], message_id))
        self.assertFalse(self.store.add_fact("user likes tea.", [1, 0, 0], message_id))
        self.assertTrue(self.store.add_fact("User likes coffee.", [0, 1, 0], message_id))

        facts = self.store.search_facts([0.99, 0.01, 0], limit=1)

        self.assertEqual([fact.fact for fact in facts], ["User likes tea."])
        self.assertEqual(
            [row["fact"] for row in self.store.list_facts(limit=1)],
            ["User likes coffee."],
        )


if __name__ == "__main__":
    unittest.main()
