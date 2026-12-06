"""SQLite-backed episodic and semantic storage for RUA."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import sqlite_vec


@dataclass(frozen=True)
class HistoryMessage:
    role: str
    content: str


@dataclass(frozen=True)
class MemoryFact:
    id: int
    fact: str
    distance: float


class MemoryStore:
    """Stores chat history and fact embeddings in SQLite.

    Connections are deliberately short-lived because fact extraction happens in
    a worker thread and SQLite connections must not be shared between threads.
    """

    def __init__(self, database_path: Path, embedding_dimensions: int = 2048) -> None:
        self.database_path = database_path
        self.embedding_dimensions = embedding_dimensions
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA busy_timeout = 10000")
        connection.execute("PRAGMA foreign_keys = ON")
        connection.enable_load_extension(True)
        sqlite_vec.load(connection)
        connection.enable_load_extension(False)
        return connection

    @contextmanager
    def _session(self):
        connection = self._connect()
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def _initialize(self) -> None:
        with self._session() as connection:
            connection.execute("PRAGMA journal_mode = WAL")
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY,
                    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                    content TEXT NOT NULL,
                    thinking TEXT,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            columns = {
                row["name"]
                for row in connection.execute("PRAGMA table_info(messages)").fetchall()
            }
            if "thinking" not in columns:
                connection.execute("ALTER TABLE messages ADD COLUMN thinking TEXT")
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS memory_facts (
                    id INTEGER PRIMARY KEY,
                    fact TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    source_message_id INTEGER REFERENCES messages(id) ON DELETE SET NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            connection.execute(
                f"CREATE VIRTUAL TABLE IF NOT EXISTS memory_vectors USING vec0(embedding float[{self.embedding_dimensions}])"
            )

    def add_message(
        self, role: str, content: str, *, thinking: str | None = None
    ) -> int:
        if role not in {"user", "assistant"}:
            raise ValueError("role must be 'user' or 'assistant'")
        normalized_thinking = thinking.strip() if thinking and thinking.strip() else None
        with self._session() as connection:
            cursor = connection.execute(
                "INSERT INTO messages (role, content, thinking) VALUES (?, ?, ?)",
                (role, content, normalized_thinking),
            )
            return int(cursor.lastrowid)

    def recent_messages(
        self, limit: int = 6, *, exclude_id: int | None = None
    ) -> list[HistoryMessage]:
        if limit <= 0:
            return []
        query = "SELECT role, content FROM messages"
        parameters: list[object] = []
        if exclude_id is not None:
            query += " WHERE id != ?"
            parameters.append(exclude_id)
        query += " ORDER BY id DESC LIMIT ?"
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
            try:
                cursor = connection.execute(
                    "INSERT INTO memory_facts (fact, source_message_id) VALUES (?, ?)",
                    (normalized_fact, source_message_id),
                )
            except sqlite3.IntegrityError:
                return False
            connection.execute(
                "INSERT INTO memory_vectors (rowid, embedding) VALUES (?, ?)",
                (cursor.lastrowid, sqlite_vec.serialize_float32(vector)),
            )
        return True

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
        source_filter = ""
        parameters: list[object] = [sqlite_vec.serialize_float32(vector), limit]
        if exclude_source_message_id is not None:
            source_filter = (
                " AND (memory_facts.source_message_id IS NULL "
                "OR memory_facts.source_message_id != ?)"
            )
            parameters.append(exclude_source_message_id)
        with self._session() as connection:
            rows = connection.execute(
                f"""
                SELECT memory_facts.id, memory_facts.fact, memory_vectors.distance
                FROM memory_vectors
                JOIN memory_facts ON memory_facts.id = memory_vectors.rowid
                WHERE memory_vectors.embedding MATCH ? AND k = ?
                {source_filter}
                ORDER BY memory_vectors.distance
                """,
                parameters,
            ).fetchall()
        return [MemoryFact(int(row["id"]), row["fact"], float(row["distance"])) for row in rows]
