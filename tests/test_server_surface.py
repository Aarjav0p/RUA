import os
import unittest
from pathlib import Path

os.environ.setdefault("NVIDIA_API_KEY", "test-key")
os.environ.setdefault("RUA_DATABASE_URL", "postgresql://u:p@127.0.0.1:1/rua")

ROOT = Path(__file__).resolve().parents[1]


class ServerSurfaceTests(unittest.TestCase):
    def _route_rules(self) -> set[str]:
        from UI.server import create_app

        return {rule.rule for rule in create_app().url_map.iter_rules()}

    def test_shutdown_and_fallback_routes_are_gone(self):
        rules = self._route_rules()
        self.assertNotIn("/api/shutdown", rules)
        self.assertNotIn("/api/chat", rules)
        self.assertIn("/api/chat/stream", rules)

    def test_server_has_no_process_exit(self):
        source = (ROOT / "UI" / "server.py").read_text(encoding="utf-8")
        self.assertNotIn("os._exit", source)


if __name__ == "__main__":
    unittest.main()
