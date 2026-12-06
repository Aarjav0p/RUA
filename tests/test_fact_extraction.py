import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from memory.context import ConversationMemory
from memory.store import MemoryStore


class FakeCompletions:
    def __init__(self) -> None:
        self.kwargs: dict = {}

    def create(self, **kwargs):
        self.kwargs = kwargs
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content='["Likes tea"]'))]
        )


class FactExtractionTests(unittest.TestCase):
    def test_extraction_budget_allows_reasoning_and_stores_fact(self):
        completions = FakeCompletions()
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
        store = MemoryStore(Path(tempfile.mkdtemp()) / "facts.db")
        memory = ConversationMemory(
            store, client, lambda text, kind: [0.1] * 2048, "fake-model"
        )
        try:
            message_id = store.add_message("user", "I like tea.")
            memory._extract_and_store_facts("I like tea.", message_id)

            self.assertGreaterEqual(completions.kwargs["max_tokens"], 600)

            with store._session() as connection:
                rows = connection.execute(
                    """
                    SELECT f.fact,
                           (SELECT COUNT(*) FROM memory_vectors v WHERE v.rowid = f.id)
                    FROM memory_facts f
                    """
                ).fetchall()
            self.assertEqual([tuple(row) for row in rows], [("Likes tea", 1)])
        finally:
            memory._extractor.shutdown(wait=False)


if __name__ == "__main__":
    unittest.main()
