from __future__ import annotations

import json
import os
from collections.abc import Generator, Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from dotenv import load_dotenv
from openai import OpenAI
from memory import (
    ConversationMemory,
    MemoryBackend,
    PostgresMemoryStore,
)
from plugins.tools import (
    ALL_TOOLS,
    ClientContext,
    client_context_scope,
    current_client_context,
    run_location_tool,
    run_search_tool,
    run_time_tool,
)

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1"
DEFAULT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
# Primary - nvidia/nemotron-3.5-super-vl-120b-a12b
# Backup - nvidia/nemotron-3.5-lightning-30b-a3b

MAX_OUTPUT_TOKENS = 131_072
# Runaway guard only; the model decides each round whether to search.
MAX_TOOL_ROUNDS = 8

_TOOL_CONTINUATION_PROMPT = (
    "Answer my previous message using the tool results above, or call "
    "search_web again (or another tool) if you need more information. Cite any "
    "web sources you used as Markdown links."
)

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

Using tools:
- You have a `search_web` tool, and you alone decide when to use it. Search when it would make your answer better — current events, facts you are unsure of, sources worth citing — and answer directly when you already know enough. Search more than once when a question calls for it.
- You have `get_current_time` and `get_current_location` tools for live date/time and the user's current location. Always use `get_current_time` (never `search_web`) for current date or time questions, passing an explicit IANA timezone when asked about a different city. Use `get_current_location` when asked where the user is or for a local query without an explicit city.
- Cite the pages you used as Markdown links when using `search_web`. Never invent a URL, a quote, or a source.
- If a tool fails or returns limited context (for example, browser geolocation was not shared), state that plainly without guessing.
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


def _format_runtime_context(client_context: ClientContext | None) -> str:
    now_utc = datetime.now(timezone.utc)
    lines = [f"Current UTC time: {now_utc.strftime('%Y-%m-%d %H:%M UTC')}"]
    if client_context is not None:
        if client_context.timezone:
            lines.append(f"Client timezone: {client_context.timezone}")
        if client_context.source == "web":
            geo_line = f"Browser geolocation: {client_context.geolocation_status}"
            if (
                client_context.latitude is not None
                and client_context.longitude is not None
            ):
                geo_line += " (coordinates available via get_current_location)"
            lines.append(geo_line)
    return "\n\nRuntime environment:\n" + "\n".join(lines)


def _prepare_messages(
    prompt: str, *, client_context: ClientContext | None = None
) -> list[dict[str, Any]]:
    if not prompt.strip():
        raise ValueError("prompt must not be empty")

    ctx = client_context if client_context is not None else current_client_context()
    user_message_id = conversation_memory.remember_user_message(prompt)
    context = conversation_memory.retrieve_context(prompt, user_message_id)
    system_content = (
        SYSTEM_PROMPT
        + context.format_for_system_prompt()
        + _format_runtime_context(ctx)
    )
    return [
        {"role": "system", "content": system_content},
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


def _stream_round(
    messages: list[dict[str, Any]], *, allow_tools: bool
) -> Generator[
    LLMStreamEvent, None, tuple[list[str], list[str], dict[int, dict[str, str]]]
]:
    """Stream one completion, collecting content, thinking, and tool calls."""
    content_parts: list[str] = []
    thinking_parts: list[str] = []
    tool_calls: dict[int, dict[str, str]] = {}
    splitter = _InlineThinkSplitter()
    used_reasoning_field = False

    request: dict[str, Any] = {
        "model": DEFAULT_MODEL,
        "messages": messages,
        "temperature": 1,
        "top_p": 0.95,
        "max_tokens": MAX_OUTPUT_TOKENS,
        "reasoning_effort": "high",
        "stream": True,
    }
    if allow_tools:
        request["tools"] = list(ALL_TOOLS)
        request["tool_choice"] = "auto"

    stream = client.chat.completions.create(**request)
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

            for call in getattr(delta, "tool_calls", None) or []:
                slot = tool_calls.setdefault(
                    call.index, {"id": "", "name": "", "arguments": ""}
                )
                if getattr(call, "id", None):
                    slot["id"] = call.id
                function = getattr(call, "function", None)
                if function is not None:
                    if getattr(function, "name", None):
                        slot["name"] = function.name
                    if getattr(function, "arguments", None):
                        slot["arguments"] += function.arguments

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

    return content_parts, thinking_parts, tool_calls


def _run_tool_call(
    call: dict[str, str], *, client_context: ClientContext | None = None
) -> str:
    """Execute one model tool call and return a JSON string for the tool message."""
    name = call["name"]
    if name not in ("search_web", "get_current_time", "get_current_location"):
        return json.dumps({"error": f"Unknown tool: {name}"})
    try:
        arguments = json.loads(call["arguments"] or "{}")
    except json.JSONDecodeError:
        return json.dumps({"error": "The tool arguments were not valid JSON."})
    if not isinstance(arguments, dict):
        return json.dumps({"error": "The tool arguments must be an object."})
    if name == "search_web":
        return run_search_tool(arguments)
    if name == "get_current_time":
        return run_time_tool(arguments, client_context=client_context)
    return run_location_tool(arguments, client_context=client_context)


def stream_llm(
    prompt: str, *, client_context: ClientContext | None = None
) -> Iterator[LLMStreamEvent]:
    """Stream thinking and content, calling tools when the model asks."""
    ctx = client_context if client_context is not None else current_client_context()
    with client_context_scope(ctx):
        messages = _prepare_messages(prompt, client_context=ctx)
        thinking_parts: list[str] = []
        tool_rounds = 0

        content_parts, round_thinking, tool_calls = yield from _stream_round(
            messages, allow_tools=True
        )
        thinking_parts.extend(round_thinking)

        while tool_calls:
            calls = [
                tool_calls[index]
                for index in sorted(tool_calls)
                if tool_calls[index]["name"]
            ]
            if not calls:
                break
            allow_tools = tool_rounds < MAX_TOOL_ROUNDS
            tool_rounds += 1
            messages.append(
                {
                    "role": "assistant",
                    "content": "".join(content_parts) or None,
                    "tool_calls": [
                        {
                            "id": call["id"] or f"call_{index}",
                            "type": "function",
                            "function": {
                                "name": call["name"],
                                "arguments": call["arguments"] or "{}",
                            },
                        }
                        for index, call in enumerate(calls)
                    ],
                }
            )
            for index, call in enumerate(calls):
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": call["id"] or f"call_{index}",
                        "content": _run_tool_call(call, client_context=ctx),
                    }
                )
            # This model sometimes returns only reasoning after a tool result, so
            # ask for the answer explicitly.
            messages.append({"role": "user", "content": _TOOL_CONTINUATION_PROMPT})

            content_parts, round_thinking, tool_calls = yield from _stream_round(
                messages, allow_tools=allow_tools
            )
            if thinking_parts and round_thinking:
                thinking_parts.append("\n\n")
            thinking_parts.extend(round_thinking)
            if not allow_tools:
                break

        answer = "".join(content_parts).strip()
        if not answer:
            raise RuntimeError("The LLM returned an empty response.")

        thinking = "".join(thinking_parts).strip() or None
        conversation_memory.remember_assistant_message(answer, thinking=thinking)
        yield LLMStreamEvent(
            kind="done",
            response=LLMResponse(content=answer, thinking=thinking),
        )


