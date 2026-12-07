import os
import unittest
from unittest import mock

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

from memory.postgres_store import PostgresMemoryStore


class StoreSelectionTests(unittest.TestCase):
    def test_missing_database_url_raises_a_clear_error(self):
        from core import llm

        with mock.patch.dict(os.environ, {"RUA_DATABASE_URL": ""}):
            with self.assertRaises(RuntimeError):
                llm._build_memory_store()

    def test_database_url_selects_lazy_postgres_store(self):
        from core import llm

        with mock.patch.dict(
            os.environ, {"RUA_DATABASE_URL": "postgresql://u:p@127.0.0.1:1/rua"}
        ):
            store = llm._build_memory_store()

        self.assertIsInstance(store, PostgresMemoryStore)


if __name__ == "__main__":
    unittest.main()
