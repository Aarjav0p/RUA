import unittest
from types import SimpleNamespace

from memory.context import ConversationMemory


class FakeCompletions:
    def __init__(self) -> None:
        self.kwargs: dict = {}

    def create(self, **kwargs):
        self.kwargs = kwargs
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content='["Likes tea"]'))]
        )


class FakeStore:
    def __init__(self) -> None:
        self.facts: list[tuple[str, int, int]] = []
        self.messages: list[tuple[str, str]] = []

    def add_message(self, role: str, content: str, *, thinking=None) -> int:
        self.messages.append((role, content))
        return len(self.messages)

    def add_fact(self, fact: str, embedding, source_message_id: int) -> bool:
        self.facts.append((fact, len(list(embedding)), source_message_id))
        return True


class FactExtractionTests(unittest.TestCase):
    def test_extraction_budget_allows_reasoning_and_stores_fact(self):
        completions = FakeCompletions()
        client = SimpleNamespace(chat=SimpleNamespace(completions=completions))
        store = FakeStore()
        memory = ConversationMemory(
            store, client, lambda text, kind: [0.1] * 2048, "fake-model"
        )
        try:
            message_id = store.add_message("user", "I like tea.")

            memory._extract_and_store_facts("I like tea.", message_id)

            self.assertGreaterEqual(completions.kwargs["max_tokens"], 600)
            self.assertEqual(store.facts, [("Likes tea", 2048, message_id)])
        finally:
            memory._extractor.shutdown(wait=False)


if __name__ == "__main__":
    unittest.main()
