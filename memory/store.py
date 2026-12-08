"""Shared memory records and the storage backend contract."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable, Protocol


@dataclass(frozen=True)
class HistoryMessage:
    role: str
    content: str


@dataclass(frozen=True)
class MemoryFact:
    id: int
    fact: str
    distance: float


class MemoryBackend(Protocol):
    """The storage surface used by ConversationMemory and the HTTP API."""

    def add_message(
        self, role: str, content: str, *, thinking: str | None = None
    ) -> int: ...

    def recent_messages(
        self, limit: int = 6, *, exclude_id: int | None = None
    ) -> list[HistoryMessage]: ...

    def add_fact(
        self, fact: str, embedding: Iterable[float], source_message_id: int
    ) -> bool: ...

    def search_facts(
        self,
        query_embedding: Iterable[float],
        limit: int = 3,
        *,
        exclude_source_message_id: int | None = None,
    ) -> list[MemoryFact]: ...

    def list_messages(self, limit: int = 80) -> list[dict[str, Any]]: ...

    def list_facts(self, limit: int = 100) -> list[dict[str, Any]]: ...

    def latest_user_message(self) -> tuple[int | None, str | None]: ...

    def counts(self) -> dict[str, int]: ...

    def clear_all(self) -> None: ...
