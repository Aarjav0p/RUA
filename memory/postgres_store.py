"""Postgres + pgvector storage for RUA's deployed memory."""

from __future__ import annotations

import atexit
import threading
from contextlib import contextmanager
from typing import Any, Iterable

from psycopg import connect
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .store import HistoryMessage, MemoryFact


def _vector_literal(vector: Iterable[float]) -> str:
    return "[" + ",".join(str(float(value)) for value in vector) + "]"


class PostgresMemoryStore:
    """Stores chat history and fact embeddings in Postgres with pgvector."""

    def __init__(self, connection_string: str, embedding_dimensions: int = 2048) -> None:
        self.connection_string = connection_string
        self.embedding_dimensions = embedding_dimensions
        self._ready = False
        self._init_lock = threading.Lock()
        self._pool: ConnectionPool | None = None

    @contextmanager
    def _session(self):
        self._initialize()
        with self._get_pool().connection() as connection:
            yield connection

    def _get_pool(self) -> ConnectionPool:
        """Reuse connections so a turn does not pay a TLS handshake per query."""
        with self._init_lock:
            if self._pool is None:
                self._pool = ConnectionPool(
                    self.connection_string,
                    min_size=1,
                    max_size=3,
                    open=True,
                    configure=self._configure,
                )
                atexit.register(self._pool.close)
            return self._pool

    def close(self) -> None:
        """Release the pool; the next query reopens it lazily."""
        with self._init_lock:
            if self._pool is not None:
                self._pool.close()
                self._pool = None

    @staticmethod
    def _configure(connection: Any) -> None:
        connection.row_factory = dict_row
        # Single-statement reads and writes need no explicit transaction.
        connection.autocommit = True

    def _initialize(self) -> None:
        if self._ready:
            return
        with self._init_lock:
            if self._ready:
                return
            with connect(self.connection_string, row_factory=dict_row) as connection:
                connection.execute("create extension if not exists vector")
                connection.execute(
                    """
                    create table if not exists messages (
                        id bigint generated always as identity primary key,
                        role text not null check (role in ('user', 'assistant')),
                        content text not null,
                        thinking text,
                        created_at timestamptz not null default now()
                    )
                    """
                )
                connection.execute(
                    f"""
                    create table if not exists memory_facts (
                        id bigint generated always as identity primary key,
                        fact text not null,
                        embedding vector({self.embedding_dimensions}) not null,
                        source_message_id bigint references messages(id) on delete set null,
                        created_at timestamptz not null default now()
                    )
                    """
                )
                connection.execute(
                    """
                    create unique index if not exists memory_facts_fact_key
                    on memory_facts (lower(fact))
                    """
                )
            self._ready = True

    def add_message(
        self, role: str, content: str, *, thinking: str | None = None
    ) -> int:
        if role not in {"user", "assistant"}:
            raise ValueError("role must be 'user' or 'assistant'")
        normalized_thinking = thinking.strip() if thinking and thinking.strip() else None
        with self._session() as connection:
            row = connection.execute(
                "insert into messages (role, content, thinking) "
                "values (%s, %s, %s) returning id",
                (role, content, normalized_thinking),
            ).fetchone()
        return int(row["id"])

    def recent_messages(
        self, limit: int = 6, *, exclude_id: int | None = None
    ) -> list[HistoryMessage]:
        if limit <= 0:
            return []
        query = "select role, content from messages"
        parameters: list[object] = []
        if exclude_id is not None:
            query += " where id <> %s"
            parameters.append(exclude_id)
        query += " order by id desc limit %s"
        parameters.append(limit)
        with self._session() as connection:
            rows = connection.execute(query, parameters).fetchall()
        return [HistoryMessage(row["role"], row["content"]) for row in reversed(rows)]

    def add_fact(self, fact: str, embedding: Iterable[float], source_message_id: int) -> bool:
        normalized_fact = " ".join(fact.split())
        if not normalized_fact:
            return False
        vector = list(embedding)
        if len(vector) != self.embedding_dimensions:
            raise ValueError(
                f"Expected a {self.embedding_dimensions}-dimension embedding, got {len(vector)}"
            )
        with self._session() as connection:
            row = connection.execute(
                "insert into memory_facts (fact, embedding, source_message_id) "
                "values (%s, %s::vector, %s) on conflict do nothing returning id",
                (normalized_fact, _vector_literal(vector), source_message_id),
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
                f"Expected a {self.embedding_dimensions}-dimension embedding, got {len(vector)}"
            )
        parameters: list[object] = [_vector_literal(vector)]
        source_filter = ""
        if exclude_source_message_id is not None:
            source_filter = (
                " and (source_message_id is null or source_message_id <> %s)"
            )
            parameters.append(exclude_source_message_id)
        parameters.append(limit)
        with self._session() as connection:
            rows = connection.execute(
                f"""
                select id, fact, embedding <-> %s::vector as distance
                from memory_facts
                where true {source_filter}
                order by distance
                limit %s
                """,
                parameters,
            ).fetchall()
        return [
            MemoryFact(int(row["id"]), row["fact"], float(row["distance"]))
            for row in rows
        ]

    def list_messages(self, limit: int = 80) -> list[dict[str, Any]]:
        if limit <= 0:
            return []
        with self._session() as connection:
            rows = connection.execute(
                "select id, role, content, thinking, created_at "
                "from messages order by id desc limit %s",
                (limit,),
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

    def list_facts(self, limit: int = 100) -> list[dict[str, Any]]:
        if limit <= 0:
            return []
        with self._session() as connection:
            rows = connection.execute(
                "select id, fact, source_message_id, created_at "
                "from memory_facts order by id desc limit %s",
                (limit,),
            ).fetchall()
        return [
            {
                "id": int(row["id"]),
                "fact": row["fact"],
                "source_message_id": row["source_message_id"],
                "created_at": row["created_at"].isoformat(),
            }
            for row in rows
        ]

    def latest_user_message(self) -> tuple[int | None, str | None]:
        with self._session() as connection:
            row = connection.execute(
                "select id, content from messages where role = 'user' "
                "order by id desc limit 1"
            ).fetchone()
        if row is None:
            return (None, None)
        return (int(row["id"]), str(row["content"]))

    def counts(self) -> dict[str, int]:
        with self._session() as connection:
            message_row = connection.execute(
                "select count(*) as message_count from messages"
            ).fetchone()
            fact_row = connection.execute(
                "select count(*) as fact_count from memory_facts"
            ).fetchone()
        return {
            "message_count": int(message_row["message_count"]),
            "fact_count": int(fact_row["fact_count"]),
        }

    def clear_all(self) -> None:
        """Delete every message and fact, resetting their id sequences."""
        with self._session() as connection:
            connection.execute(
                "truncate table messages, memory_facts restart identity"
            )
