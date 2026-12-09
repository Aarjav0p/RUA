import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
UI_SRC = ROOT / "UI" / "src"


class AlwaysOnAmbientContractTests(unittest.TestCase):
    def test_pause_ambient_controls_are_removed(self):
        combined_source = "\n".join(
            path.read_text(encoding="utf-8-sig")
            for path in UI_SRC.rglob("*.ts*")
        )

        self.assertNotIn("useAmbientMotion", combined_source)
        self.assertNotIn("Pause ambience", combined_source)
        self.assertNotIn("Resume ambience", combined_source)
        self.assertNotIn("Pause sphere animation", combined_source)
        self.assertNotIn("Resume sphere animation", combined_source)

    def test_ambient_motion_hook_is_removed(self):
        self.assertFalse((UI_SRC / "hooks" / "useAmbientMotion.ts").exists())

    def test_animations_retain_reduced_motion_support(self):
        sphere_source = (UI_SRC / "components" / "DottedSphere.tsx").read_text(
            encoding="utf-8-sig"
        )
        backdrop_source = (UI_SRC / "components" / "AmbientBackdrop.tsx").read_text(
            encoding="utf-8-sig"
        )

        self.assertIn("prefers-reduced-motion: reduce", sphere_source)
        self.assertIn("prefers-reduced-motion: reduce", backdrop_source)


if __name__ == "__main__":
    unittest.main()
