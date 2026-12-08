"""Guest access tokens and token-scoped memory for RUA."""

from __future__ import annotations

import hashlib
import secrets
import threading
import time
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Iterable

from .store import HistoryMessage, MemoryFact

TOKEN_PREFIX = "rua_guest_"
TOKEN_TTL_MINUTES = 30
TOKEN_MAX_TTL_MINUTES = 1440
TOKEN_LABEL_MAX_LENGTH = 40
SWEEP_INTERVAL_SECONDS = 30


@dataclass(frozen=True)
class GuestToken:
    """A live guest credential and its expiry."""

    id: int
    label: str
    token: str
    expires_at: datetime
    created_at: datetime


class GuestAccessStore:
    """Mints, lists, resolves, and revokes guest access tokens."""

    def __init__(self, base_store: Any, embedding_dimensions: int = 2048) -> None:
        self.base_store = base_store
        self.embedding_dimensions = embedding_dimensions
        self._ready = False
        self._init_lock = threading.Lock()
        self._sweep_lock = threading.Lock()
        self._last_sweep = 0.0

    @staticmethod
    def hash_token(raw: str) -> str:
        """Hash a raw token for storage and lookup."""
        return hashlib.sha256(raw.encode()).hexdigest()

    def create_token(
        self, label: str | None = None, ttl_minutes: int = TOKEN_TTL_MINUTES
    ) -> tuple[str, GuestToken]:
        """Mint a guest token and return the raw value with its record."""
        if not isinstance(ttl_minutes, int) or isinstance(ttl_minutes, bool):
            raise ValueError("ttl_minutes must be an integer")
        if ttl_minutes < 1 or ttl_minutes > TOKEN_MAX_TTL_MINUTES:
            raise ValueError(
                f"ttl_minutes must be between 1 and {TOKEN_MAX_TTL_MINUTES}"
            )

        normalized_label = (label or "Guest").strip()[:TOKEN_LABEL_MAX_LENGTH] or "Guest"
        raw = TOKEN_PREFIX + secrets.token_urlsafe(24)

        self._ensure_schema()
        with self.base_store._session() as connection:
            row = connection.execute(
                "insert into access_tokens (label, token, token_hash, expires_at) "
                "values (%s, %s, %s, now() + make_interval(mins => %s)) returning id",
                (
                    normalized_label,
                    raw,
                    self.hash_token(raw),
                    ttl_minutes,
                ),
            ).fetchone()
            record = connection.execute(
                "select id, label, token, expires_at, created_at "
                "from access_tokens where id = %s",
                (row["id"],),
            ).fetchone()

        return raw, self._to_token(record)

    def list_tokens(self) -> list[GuestToken]:
        """Return every live token, oldest first."""
        self._ensure_schema()
        self.sweep()
        with self.base_store._session() as connection:
            rows = connection.execute(
                "select id, label, token, expires_at, created_at from access_tokens "
                "where expires_at > now() order by id"
            ).fetchall()
        return [self._to_token(row) for row in rows]

    def find_live_by_hash(self, token_hash: str) -> GuestToken | None:
        """Resolve a token hash to a live token, or None when it is gone."""
        self._ensure_schema()
        self.sweep()
        with self.base_store._session() as connection:
            row = connection.execute(
                "select id, label, token, expires_at, created_at from access_tokens "
                "where token_hash = %s and expires_at > now()",
                (token_hash,),
            ).fetchone()
        return self._to_token(row) if row else None

    def revoke(self, token_id: int) -> bool:
        """Delete a token; its guest messages and facts cascade with it."""
        self._ensure_schema()
        with self.base_store._session() as connection:
            row = connection.execute(
                "delete from access_tokens where id = %s returning id", (token_id,)
            ).fetchone()
        return row is not None

    def sweep(self, *, force: bool = False) -> int:
        """Delete expired tokens and their cascaded guest data."""
        self._ensure_schema()
        with self._sweep_lock:
            now = time.monotonic()
            if not force and now - self._last_sweep < SWEEP_INTERVAL_SECONDS:
                return 0
            self._last_sweep = now
        with self.base_store._session() as connection:
            row = connection.execute(
                "delete from access_tokens where expires_at <= now() returning id"
            ).fetchall()
        return len(row)

    def _to_token(self, row: dict[str, Any]) -> GuestToken:
        return GuestToken(
            id=int(row["id"]),
            label=str(row["label"]),
            token=str(row["token"]),
            expires_at=row["expires_at"],
            created_at=row["created_at"],
        )

    def _ensure_schema(self) -> None:
        if self._ready:
            return
        with self._init_lock:
            if self._ready:
                return
            with self.base_store._session() as connection:
                connection.execute(
                    """
                    create table if not exists access_tokens (
                        id bigint generated always as identity primary key,
                        label text not null default 'Guest',
                        token text not null unique,
                        token_hash text not null unique,
                        expires_at timestamptz not null,
                        created_at timestamptz not null default now()
                    )
                    """
                )
                connection.execute(
                    "create index if not exists access_tokens_expires_at_idx "
                    "on access_tokens (expires_at)"
                )
                connection.execute(
                    """
                    create table if not exists guest_messages (
                        id bigint generated always as identity primary key,
                        token_id bigint not null references access_tokens(id) on delete cascade,
                        role text not null check (role in ('user', 'assistant')),
                        content text not null,
                        thinking text,
                        created_at timestamptz not null default now()
                    )
                    """
                )
                connection.execute(
                    "create index if not exists guest_messages_token_id_idx "
                    "on guest_messages (token_id, id)"
                )
                connection.execute(
                    f"""
                    create table if not exists guest_facts (
                        id bigint generated always as identity primary key,
                        token_id bigint not null references access_tokens(id) on delete cascade,
                        fact text not null,
                        embedding vector({self.embedding_dimensions}) not null,
                        source_message_id bigint references guest_messages(id) on delete set null,
                        created_at timestamptz not null default now()
                    )
                    """
                )
                connection.execute(
                    "create unique index if not exists guest_facts_token_fact_key "
                    "on guest_facts (token_id, lower(fact))"
                )
            self._ready = True


class GuestMemoryStore:
    """The memory surface for one guest token; every query is token-scoped."""

    def __init__(
        self, base_store: Any, token_id: int, embedding_dimensions: int = 2048
    ) -> None:
        self.base_store = base_store
        self.token_id = token_id
        self.embedding_dimensions = embedding_dimensions

    def add_message(
        self, role: str, content: str, *, thinking: str | None = None
    ) -> int:
        if role not in {"user", "assistant"}:
            raise ValueError("role must be 'user' or 'assistant'")
        normalized_thinking = thinking.strip() if thinking and thinking.strip() else None
        with self.base_store._session() as connection:
            row = connection.execute(
                "insert into guest_messages (token_id, role, content, thinking) "
                "values (%s, %s, %s, %s) returning id",
                (self.token_id, role, content, normalized_thinking),
            ).fetchone()
        return int(row["id"])

    def recent_messages(
        self, limit: int = 6, *, exclude_id: int | None = None
    ) -> list[HistoryMessage]:
        if limit <= 0:
            return []
        query = "select id, role, content from guest_messages where token_id = %s"
        parameters: list[object] = [self.token_id]
        if exclude_id is not None:
            query += " and id <> %s"
            parameters.append(exclude_id)
        query += " order by id desc limit %s"
        parameters.append(limit)
        with self.base_store._session() as connection:
            rows = connection.execute(query, parameters).fetchall()
        return [HistoryMessage(row["role"], row["content"]) for row in reversed(rows)]

    def add_fact(
        self, fact: str, embedding: Iterable[float], source_message_id: int
    ) -> bool:
        normalized_fact = " ".join(fact.split())
        if not normalized_fact:
            return False
        vector = list(embedding)
        if len(vector) != self.embedding_dimensions:
            raise ValueError(
                f"Expected a {self.embedding_dimensions}-dimension embedding, "
                f"got {len(vector)}"
            )
        with self.base_store._session() as connection:
            row = connection.execute(
                "insert into guest_facts (token_id, fact, embedding, source_message_id) "
                "values (%s, %s, %s::vector, %s) on conflict do nothing returning id",
                (
                    self.token_id,
                    normalized_fact,
                    _vector_literal(vector),
                    source_message_id,
                ),
            ).fetchone()
        return row is not None

    def search_facts(
        self,
        query_embedding: Iterable[float],
        limit: int = 3,
        *,
        exclude_source_message_id: int | None = None,
    ) -> list[MemoryFact]:
        if limit <= 0:
            return []
        vector = list(query_embedding)
        if len(vector) != self.embedding_dimensions:
            raise ValueError(
                f"Expected a {self.embedding_dimensions}-dimension embedding, "
                f"got {len(vector)}"
            )
        parameters: list[object] = [self.token_id, _vector_literal(vector)]
        source_filter = ""
        if exclude_source_message_id is not None:
            source_filter = (
                " and (source_message_id is null or source_message_id <> %s)"
            )
            parameters.append(exclude_source_message_id)
        parameters.append(limit)
        with self.base_store._session() as connection:
            rows = connection.execute(
                f"""
                select id, fact, embedding <-> %s::vector as distance
                from guest_facts
                where token_id = %s {source_filter}
                order by distance
                limit %s
                """,
                [parameters[1], parameters[0], *parameters[2:]],
            ).fetchall()
        return [
            MemoryFact(int(row["id"]), row["fact"], float(row["distance"]))
            for row in rows
        ]

    def list_messages(self, limit: int = 80) -> list[dict[str, Any]]:
        if limit <= 0:
            return []
        with self.base_store._session() as connection:
            rows = connection.execute(
                "select id, role, content, thinking, created_at from guest_messages "
                "where token_id = %s order by id desc limit %s",
                (self.token_id, limit),
            ).fetchall()
        return [
            {
                "id": int(row["id"]),
                "role": row["role"],
                "content": row["content"],
                "thinking": row["thinking"],
                "created_at": row["created_at"].isoformat(),
            }
            for row in reversed(rows)
        ]

    def latest_user_message(self) -> tuple[int | None, str | None]:
        with self.base_store._session() as connection:
            row = connection.execute(
                "select id, content from guest_messages "
                "where token_id = %s and role = 'user' order by id desc limit 1",
                (self.token_id,),
            ).fetchone()
        if row is None:
            return (None, None)
        return (int(row["id"]), str(row["content"]))


def _vector_literal(vector: Iterable[float]) -> str:
    return "[" + ",".join(str(float(value)) for value in vector) + "]"
