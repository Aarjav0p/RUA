"""Build the web UI and serve the production preview on one port.

Usage:
    .venv\\Scripts\\python.exe preview.py

Then open http://127.0.0.1:8000
"""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UI_DIR = ROOT / "UI"
PORT = 8000


def build_ui() -> None:
    npm = shutil.which("npm")
    if npm is None:
        sys.exit("npm was not found on PATH. Install Node.js first.")

    print("Building the web UI (this takes a few seconds)...")
    if not (UI_DIR / "node_modules").is_dir():
        subprocess.run([npm, "install"], cwd=UI_DIR, check=True)
    subprocess.run([npm, "run", "build"], cwd=UI_DIR, check=True)


def main() -> None:
    build_ui()
    print(f"Starting RUA at http://127.0.0.1:{PORT}")
    sys.exit(
        subprocess.call([sys.executable, str(UI_DIR / "server.py"), "--port", str(PORT)])
    )


if __name__ == "__main__":
    main()
