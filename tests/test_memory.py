import tempfile
import unittest
from pathlib import Path

from memory import MemoryStore


class MemoryStoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_directory = tempfile.TemporaryDirectory()
        self.store = MemoryStore(Path(self.temp_directory.name) / "memory.db", embedding_dimensions=3)

    def tearDown(self) -> None:
        self.temp_directory.cleanup()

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

    def test_stores_thinking_and_migrates_legacy_messages_table(self) -> None:
        message_id = self.store.add_message(
            "assistant", "Final answer.", thinking="Step-by-step reasoning."
        )
        with self.store._session() as connection:
            row = connection.execute(
                "SELECT content, thinking FROM messages WHERE id = ?", (message_id,)
            ).fetchone()
        self.assertEqual(row["content"], "Final answer.")
        self.assertEqual(row["thinking"], "Step-by-step reasoning.")

        import sqlite3

        legacy_path = Path(self.temp_directory.name) / "legacy.db"
        conn = sqlite3.connect(legacy_path)
        conn.execute(
            "CREATE TABLE messages (id INTEGER PRIMARY KEY, role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
        )
        conn.execute("INSERT INTO messages (role, content) VALUES ('assistant', 'Old reply')")
        conn.commit()
        conn.close()

        migrated = MemoryStore(legacy_path, embedding_dimensions=3)
        with migrated._session() as connection:
            cols = {
                r["name"]
                for r in connection.execute("PRAGMA table_info(messages)").fetchall()
            }
            self.assertIn("thinking", cols)
            old_row = connection.execute("SELECT content, thinking FROM messages").fetchone()
        self.assertEqual(old_row["content"], "Old reply")
        self.assertIsNone(old_row["thinking"])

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
