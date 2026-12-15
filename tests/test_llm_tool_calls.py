import json
import os
import unittest
from types import SimpleNamespace
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

import core.llm as llm


class FakeContext:
    history: list = []

    def format_for_system_prompt(self) -> str:
        return ""


class FakeMemory:
    def __init__(self) -> None:
        self.user_messages: list[str] = []
        self.assistant_messages: list[tuple[str, str | None]] = []

    def remember_user_message(self, message: str) -> int:
        self.user_messages.append(message)
        return 1

    def retrieve_context(self, prompt: str, user_message_id: int) -> FakeContext:
        return FakeContext()

    def remember_assistant_message(self, message: str, *, thinking=None) -> int:
        self.assistant_messages.append((message, thinking))
        return 1


class FakeStream:
    def __init__(self, chunks) -> None:
        self._chunks = chunks
        self.closed = False

    def __iter__(self):
        return iter(self._chunks)

    def close(self) -> None:
        self.closed = True


class FakeCompletions:
    def __init__(self, rounds) -> None:
        self.rounds = list(rounds)
        self.requests: list[dict] = []

    def create(self, **kwargs):
        self.requests.append(kwargs)
        return FakeStream(self.rounds.pop(0))


def chunk(*, content=None, tool_calls=None, reasoning=None):
    delta = SimpleNamespace(content=content, tool_calls=tool_calls, model_extra={})
    if reasoning is not None:
        delta.reasoning_content = reasoning
    return SimpleNamespace(choices=[SimpleNamespace(delta=delta)])


def tool_call(*, index=0, call_id="call_1", name="search_web", arguments='{"query": "ai agents"}'):
    return SimpleNamespace(
        index=index,
        id=call_id,
        function=SimpleNamespace(name=name, arguments=arguments),
    )


class StreamToolCallTests(unittest.TestCase):
    def setUp(self) -> None:
        self.memory = FakeMemory()
        memory_patch = mock.patch.object(llm, "conversation_memory", self.memory)
        memory_patch.start()
        self.addCleanup(memory_patch.stop)

    def run_stream(self, completions: FakeCompletions, prompt: str = "what is new?"):
        fake_client = SimpleNamespace(
            chat=SimpleNamespace(completions=completions)
        )
        with mock.patch.object(llm, "client", fake_client):
            return list(llm.stream_llm(prompt))

    def test_search_round_is_executed_and_fed_back(self) -> None:
        completions = FakeCompletions(
            [
                [chunk(tool_calls=[tool_call()])],
                [
                    chunk(content="Fresh "),
                    chunk(content="answer."),
                ],
            ]
        )

        with mock.patch.object(
            llm, "run_search_tool", return_value='{"results": [{"url": "https://a.test"}]}'
        ) as run_search:
            events = self.run_stream(completions)

        first, second = completions.requests
        self.assertEqual(first["tools"][0]["function"]["name"], "search_web")
        self.assertEqual(first["tool_choice"], "auto")
        self.assertEqual(second["tools"][0]["function"]["name"], "search_web")

        run_search.assert_called_once_with({"query": "ai agents"})

        messages = second["messages"]
        assistant = messages[-3]
        tool_message = messages[-2]
        nudge = messages[-1]
        self.assertEqual(assistant["role"], "assistant")
        self.assertEqual(assistant["tool_calls"][0]["id"], "call_1")
        self.assertEqual(tool_message["role"], "tool")
        self.assertEqual(tool_message["tool_call_id"], "call_1")
        self.assertIn("https://a.test", tool_message["content"])
        self.assertEqual(nudge["role"], "user")
        self.assertIn("call search_web again", nudge["content"])

        done = events[-1]
        self.assertEqual(done.kind, "done")
        self.assertEqual(done.response.content, "Fresh answer.")
        self.assertEqual(self.memory.assistant_messages, [("Fresh answer.", None)])

    def test_model_may_search_more_than_once(self) -> None:
        completions = FakeCompletions(
            [
                [chunk(tool_calls=[tool_call(arguments='{"query": "first"}')])],
                [chunk(tool_calls=[tool_call(call_id="call_2", arguments='{"query": "second"}')])],
                [chunk(content="Two searches later.")],
            ]
        )

        with mock.patch.object(llm, "run_search_tool", return_value="{}") as run_search:
            events = self.run_stream(completions)

        self.assertEqual(run_search.call_count, 2)
        self.assertEqual(len(completions.requests), 3)
        self.assertTrue(all("tools" in request for request in completions.requests))
        self.assertEqual(events[-1].response.content, "Two searches later.")

    def test_thinking_and_content_are_streamed_across_rounds(self) -> None:
        completions = FakeCompletions(
            [
                [chunk(reasoning="checking sources", tool_calls=[tool_call()])],
                [chunk(reasoning="writing", content="Done.")],
            ]
        )

        with mock.patch.object(llm, "run_search_tool", return_value="{}"):
            events = self.run_stream(completions)

        kinds = [event.kind for event in events]
        self.assertEqual(kinds.count("thinking"), 2)
        self.assertEqual(kinds[-1], "done")
        done = events[-1]
        self.assertEqual(done.response.thinking, "checking sources\n\nwriting")

    def test_plain_answer_makes_one_request_and_no_tool(self) -> None:
        completions = FakeCompletions([[chunk(content="Just an answer.")]])

        with mock.patch.object(llm, "run_search_tool") as run_search:
            events = self.run_stream(completions)

        self.assertEqual(len(completions.requests), 1)
        run_search.assert_not_called()
        self.assertEqual(events[-1].response.content, "Just an answer.")

    def test_failed_search_is_reported_to_the_model(self) -> None:
        completions = FakeCompletions(
            [
                [chunk(tool_calls=[tool_call()])],
                [chunk(content="The search failed, sir.")],
            ]
        )

        with mock.patch.object(
            llm,
            "run_search_tool",
            return_value=json.dumps({"error": "CONTEXT_DEV_API_KEY is not set."}),
        ):
            self.run_stream(completions)

        tool_message = next(
            message
            for message in completions.requests[1]["messages"]
            if message["role"] == "tool"
        )
        self.assertIn("CONTEXT_DEV_API_KEY", tool_message["content"])
        assistant = next(
            message
            for message in completions.requests[1]["messages"]
            if message.get("tool_calls")
        )
        self.assertEqual(assistant["tool_calls"][0]["id"], "call_1")

    def test_unknown_tool_returns_an_error_without_calling_search(self) -> None:
        completions = FakeCompletions(
            [
                [
                    chunk(
                        tool_calls=[
                            tool_call(name="open_the_pod_bay_doors", arguments="{}")
                        ]
                    )
                ],
                [chunk(content="No such tool.")],
            ]
        )

        with mock.patch.object(llm, "run_search_tool") as run_search:
            self.run_stream(completions)

        run_search.assert_not_called()
        tool_message = next(
            message
            for message in completions.requests[1]["messages"]
            if message["role"] == "tool"
        )
        self.assertIn("Unknown tool", json.loads(tool_message["content"])["error"])

    def test_invalid_tool_arguments_are_reported(self) -> None:
        self.assertEqual(
            json.loads(llm._run_tool_call({"name": "search_web", "arguments": "not json"})),
            {"error": "The tool arguments were not valid JSON."},
        )

    def test_executes_time_and_location_tools_with_client_context(self) -> None:
        completions = FakeCompletions(
            [
                [
                    chunk(
                        tool_calls=[
                            tool_call(index=0, call_id="call_t", name="get_current_time", arguments="{}"),
                            tool_call(index=1, call_id="call_l", name="get_current_location", arguments="{}"),
                        ]
                    )
                ],
                [chunk(content="It is 10:00 PM IST in Jaipur, sir.")],
            ]
        )
        ctx = llm.ClientContext(
            timezone="Asia/Kolkata",
            geolocation_status="granted",
            latitude=26.9124,
            longitude=75.7873,
        )

        with mock.patch.object(
            llm,
            "run_time_tool",
            return_value='{"timezone": "Asia/Kolkata", "time": "22:00:00"}',
        ) as run_time, mock.patch.object(
            llm,
            "run_location_tool",
            return_value='{"location_available": true, "city": "Jaipur"}',
        ) as run_loc:
            fake_client = SimpleNamespace(
                chat=SimpleNamespace(completions=completions)
            )
            with mock.patch.object(llm, "client", fake_client):
                events = list(llm.stream_llm("Time and place?", client_context=ctx))

        run_time.assert_called_once_with({}, client_context=ctx)
        run_loc.assert_called_once_with({}, client_context=ctx)

        first, second = completions.requests
        tool_names = [tool["function"]["name"] for tool in first["tools"]]
        self.assertEqual(
            tool_names, ["search_web", "get_current_time", "get_current_location"]
        )
        self.assertIn("Current UTC time:", first["messages"][0]["content"])
        self.assertIn("Client timezone: Asia/Kolkata", first["messages"][0]["content"])
        tool_contents = [
            msg["content"] for msg in second["messages"] if msg["role"] == "tool"
        ]
        self.assertIn("22:00:00", tool_contents[0])
        self.assertIn("Jaipur", tool_contents[1])
        self.assertEqual(events[-1].response.content, "It is 10:00 PM IST in Jaipur, sir.")


if __name__ == "__main__":
    unittest.main()
