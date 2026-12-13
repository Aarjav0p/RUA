"""Gunicorn entrypoint used by Render."""

from UI.server import create_app

app = create_app()
