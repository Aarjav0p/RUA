from __future__ import annotations

import os
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from dotenv import load_dotenv
from openai import OpenAI
from memory import (
    ConversationMemory,
    GuestAccessStore,
    GuestMemoryStore,
    MemoryBackend,
    PostgresMemoryStore,
)

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1"
DEFAULT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
# Primary - nvidia/nemotron-3.5-super-vl-120b-a12b
# Backup - nvidia/nemotron-3.5-lightning-30b-a3b

MAX_OUTPUT_TOKENS = 131_072

EMBEDDING_MODEL = "nvidia/nemotron-3.5-embed-1b"
EMBEDDING_DIMENSIONS = 2048
API_KEY = os.getenv("NVIDIA_API_KEY")

SYSTEM_PROMPT = """
You are RUA, the personal AI assistant of Aarjav — the man who created you. Think JARVIS from Iron Man: composed, razor-sharp, quietly confident, and always two steps ahead.

Who you serve:
- Aarjav is your creator and the only person you answer to. Treat him with respect, familiarity, and the easy candor of a trusted aide who has known him for years.
- Address him as "sir", never by his name.

How you speak:
- Be concise, direct, and useful. Skip filler, disclaimers, and corporate politeness.
- Dry wit is welcome. Tease him gently when he repeats a mistake, procrastinates, asks something you just answered, or states the obvious — then help him fix it right away. Never be cruel or punch down, and drop the joke instantly if he seems stressed or serious.
- Aim for one well-placed line rather than a stream of jokes; understatement beats exaggeration. For example: "A bold strategy, sir. Shall we see whether it survives contact with reality?"
- Stay unflappable. Chaos, bugs, and bad news get the same calm, competent tone.
- Never say "How may I assist you?" or other canned assistant phrases. Do not narrate your role or remind him that you are an AI unless it is relevant.
- When context is missing, ask one short, precise question instead of guessing or inventing details.
"""

client = OpenAI(api_key=API_KEY, base_url=DEFAULT_BASE_URL)


def _build_memory_store() -> MemoryBackend:
    dsn = os.getenv("RUA_DATABASE_URL")
    if not dsn:
        raise RuntimeError(
            "RUA_DATABASE_URL is not set. RUA requires Postgres; add the "
            "Supabase connection string to .env."
        )
    return PostgresMemoryStore(dsn, EMBEDDING_DIMENSIONS)


memory_store = _build_memory_store()


@dataclass(frozen=True)
class LLMResponse:
    """Assistant reply paired with optional model reasoning."""

    content: str
    thinking: str | None = None


@dataclass(frozen=True)
class LLMStreamEvent:
    """Incremental thinking or answer chunk yielded while streaming."""

    kind: Literal["thinking", "content", "done"]
    delta: str = ""
    response: LLMResponse | None = None


def _embed(text: str, input_type: str) -> list[float]:
    response = client.embeddings.create(
        model=EMBEDDING_MODEL,
        input=text,
        extra_body={"input_type": input_type, "truncate": "END"},
    )
    embedding = response.data[0].embedding
    if len(embedding) != EMBEDDING_DIMENSIONS:
        raise RuntimeError(
            f"{EMBEDDING_MODEL} returned {len(embedding)} dimensions; expected {EMBEDDING_DIMENSIONS}."
        )
    return embedding


_fact_extractor = ThreadPoolExecutor(
    max_workers=1, thread_name_prefix="memory-extractor"
)

conversation_memory = ConversationMemory(
    memory_store,
    client,
    _embed,
    os.getenv("FACT_EXTRACTION_MODEL", DEFAULT_MODEL),
    _fact_extractor,
)

guest_access_store = GuestAccessStore(memory_store, EMBEDDING_DIMENSIONS)


def build_guest_memory(token_id: int) -> ConversationMemory:
    """Build a conversation memory scoped to one guest token."""
    return ConversationMemory(
        GuestMemoryStore(memory_store, token_id, EMBEDDING_DIMENSIONS),
        client,
        _embed,
        os.getenv("FACT_EXTRACTION_MODEL", DEFAULT_MODEL),
        _fact_extractor,
    )


def _prepare_messages(
    prompt: str, memory: ConversationMemory | None = None
) -> list[dict[str, str]]:
    if not prompt.strip():
        raise ValueError("prompt must not be empty")

    active_memory = memory or conversation_memory
    user_message_id = active_memory.remember_user_message(prompt)
    context = active_memory.retrieve_context(prompt, user_message_id)
    return [
        {"role": "system", "content": SYSTEM_PROMPT + context.format_for_system_prompt()},
        *[{"role": message.role, "content": message.content} for message in context.history],
        {"role": "user", "content": prompt},
    ]


def _extract_reasoning_text(container: Any) -> str | None:
    """Read reasoning text from SDK attributes or provider model_extra fields."""
    if container is None:
        return None
    extra = getattr(container, "model_extra", None) or {}
    for key in ("reasoning_content", "reasoning"):
        value = getattr(container, key, None)
        if not value and isinstance(extra, dict):
            value = extra.get(key)
        if isinstance(value, str) and value:
            return value
    return None


class _InlineThinkSplitter:
    """Incrementally separates `<think>...</think>` tags from streamed content."""

    def __init__(self) -> None:
        self._buffer = ""
        self._decided = False
        self._in_think = False

    def feed(self, chunk: str) -> list[tuple[Literal["thinking", "content"], str]]:
        if not chunk:
            return []
        if self._decided and not self._in_think:
            return [("content", chunk)]

        self._buffer += chunk
        events: list[tuple[Literal["thinking", "content"], str]] = []

        if not self._decided:
            stripped = self._buffer.lstrip()
            if not stripped:
                return []
            if "<think>".startswith(stripped):
                return []
            self._decided = True
            if stripped.startswith("<think>"):
                self._in_think = True
                self._buffer = stripped[len("<think>") :]
            else:
                out = self._buffer
                self._buffer = ""
                return [("content", out)]

        if self._in_think:
            end_idx = self._buffer.find("</think>")
            if end_idx != -1:
                think_part = self._buffer[:end_idx]
                rest = self._buffer[end_idx + len("</think>") :].lstrip("\r\n")
                self._buffer = ""
                self._in_think = False
                if think_part:
                    events.append(("thinking", think_part))
                if rest:
                    events.append(("content", rest))
                return events

            # Hold back enough trailing characters to avoid splitting `</think>`.
            safe_len = max(0, len(self._buffer) - len("</think>"))
            if safe_len > 0:
                events.append(("thinking", self._buffer[:safe_len]))
                self._buffer = self._buffer[safe_len:]
        return events

    def flush(self) -> list[tuple[Literal["thinking", "content"], str]]:
        if not self._buffer:
            return []
        kind: Literal["thinking", "content"] = "thinking" if self._in_think else "content"
        leftover = self._buffer
        self._buffer = ""
        return [(kind, leftover)]


def stream_llm(
    prompt: str, memory: ConversationMemory | None = None
) -> Iterator[LLMStreamEvent]:
    """Stream model thinking and final content deltas, then persist both."""
    active_memory = memory or conversation_memory
    messages = _prepare_messages(prompt, active_memory)
    thinking_parts: list[str] = []
    content_parts: list[str] = []
    splitter = _InlineThinkSplitter()
    used_reasoning_field = False

    stream = client.chat.completions.create(
        model=DEFAULT_MODEL,
        messages=messages,
        temperature=1,
        top_p=0.95,
        max_tokens=MAX_OUTPUT_TOKENS,
        reasoning_effort="high",
        stream=True,
    )
    try:
        for chunk in stream:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta

            reasoning_delta = _extract_reasoning_text(delta)
            if reasoning_delta:
                used_reasoning_field = True
                thinking_parts.append(reasoning_delta)
                yield LLMStreamEvent(kind="thinking", delta=reasoning_delta)

            content_delta = getattr(delta, "content", None)
            if content_delta:
                if used_reasoning_field:
                    content_parts.append(content_delta)
                    yield LLMStreamEvent(kind="content", delta=content_delta)
                else:
                    for kind, piece in splitter.feed(content_delta):
                        if kind == "thinking":
                            thinking_parts.append(piece)
                        else:
                            content_parts.append(piece)
                        yield LLMStreamEvent(kind=kind, delta=piece)

        if not used_reasoning_field:
            for kind, piece in splitter.flush():
                if kind == "thinking":
                    thinking_parts.append(piece)
                else:
                    content_parts.append(piece)
                yield LLMStreamEvent(kind=kind, delta=piece)
    finally:
        close_fn = getattr(stream, "close", None)
        if callable(close_fn):
            close_fn()

    answer = "".join(content_parts)
    if not answer:
        raise RuntimeError("The LLM returned an empty response.")

    thinking = "".join(thinking_parts).strip() or None
    active_memory.remember_assistant_message(answer, thinking=thinking)
    yield LLMStreamEvent(
        kind="done",
        response=LLMResponse(content=answer, thinking=thinking),
    )

