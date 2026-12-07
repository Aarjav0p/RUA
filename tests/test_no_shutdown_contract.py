import io
import os
import unittest
from pathlib import Path
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

import main
from core.llm import SYSTEM_PROMPT, LLMResponse, LLMStreamEvent

ROOT = Path(__file__).resolve().parents[1]


class NoShutdownContractTests(unittest.TestCase):
    def test_system_prompt_has_no_shutdown_token(self):
        self.assertNotIn("SHUTDOWN", SYSTEM_PROMPT)

    def test_cli_has_no_shutdown_token(self):
        source = (ROOT / "main.py").read_text(encoding="utf-8")
        self.assertNotIn("SHUTDOWN", source)


class CliAlwaysOnTests(unittest.TestCase):
    def test_cli_survives_a_failed_turn(self):
        prompts = iter(["first", "second"])

        def fake_input(_prompt):
            try:
                return next(prompts)
            except StopIteration:
                raise EOFError

        seen = []

        def fake_stream(prompt):
            seen.append(prompt)
            if prompt == "first":
                raise RuntimeError("boom")
            yield LLMStreamEvent(kind="content", delta="ok")
            yield LLMStreamEvent(kind="done", response=LLMResponse(content="ok"))

        output = io.StringIO()
        with (
            mock.patch("builtins.input", fake_input),
            mock.patch("main.stream_llm", fake_stream),
            mock.patch("sys.stdout", output),
        ):
            main.main()

        self.assertEqual(seen, ["first", "second"])
        self.assertIn("boom", output.getvalue())


if __name__ == "__main__":
    unittest.main()
