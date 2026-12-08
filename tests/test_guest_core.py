import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

from memory.context import ConversationMemory
from memory.guest import GuestMemoryStore


class FakeMemory:
    """Stands in for ConversationMemory without touching a database."""

    def __init__(self) -> None:
        self.user_messages = []
        self.assistant_messages = []
        self.context = mock.Mock()
        self.context.format_for_system_prompt.return_value = "GUEST-CONTEXT"
        self.context.history = []

    def remember_user_message(self, message: str) -> int:
        self.user_messages.append(message)
        return 42

    def remember_assistant_message(self, message: str, *, thinking=None) -> int:
        self.assistant_messages.append((message, thinking))
        return 43

    def retrieve_context(self, prompt: str, user_message_id: int):
        return self.context


class GuestCoreTests(unittest.TestCase):
    def test_stream_llm_uses_the_given_memory(self) -> None:
        from core import llm

        guest_memory = FakeMemory()
        owner_memory = mock.Mock()

        def fake_stream(**kwargs):
            yield mock.Mock(
                choices=[
                    mock.Mock(
                        delta=mock.Mock(content="hello", reasoning_content=None)
                    )
                ]
            )

        with mock.patch.object(llm, "conversation_memory", owner_memory):
            with mock.patch.object(llm.client.chat.completions, "create", fake_stream):
                events = list(llm.stream_llm("hi", memory=guest_memory))

        self.assertEqual(
            [event.kind for event in events], ["content", "done"]
        )
        self.assertEqual(guest_memory.assistant_messages[0][0], "hello")
        owner_memory.remember_assistant_message.assert_not_called()

    def test_prepare_messages_uses_the_given_memory(self) -> None:
        from core import llm

        guest_memory = FakeMemory()

        messages = llm._prepare_messages("hi", memory=guest_memory)

        self.assertEqual(guest_memory.user_messages, ["hi"])
        self.assertIn("GUEST-CONTEXT", messages[0]["content"])
        self.assertEqual(messages[-1], {"role": "user", "content": "hi"})

    def test_build_guest_memory_scopes_to_the_token(self) -> None:
        from core import llm

        memory = llm.build_guest_memory(7)

        self.assertIsInstance(memory, ConversationMemory)
        self.assertIsInstance(memory.store, GuestMemoryStore)
        self.assertEqual(memory.store.token_id, 7)

    def test_conversation_memory_reuses_a_shared_executor(self) -> None:
        executor = ThreadPoolExecutor(max_workers=1)

        memory = ConversationMemory(
            mock.Mock(), mock.Mock(), lambda text, kind: [0.0], "model", executor
        )

        self.assertIs(memory._extractor, executor)


if __name__ == "__main__":
    unittest.main()
