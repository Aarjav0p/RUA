"""Local HTTP and SSE server for the RUA Web UI."""

from __future__ import annotations

import argparse
import hmac
import json
import logging
import os
import sys
import threading
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, request, send_from_directory, stream_with_context

UI_DIR = Path(__file__).resolve().parent
ROOT_DIR = UI_DIR.parent
DIST_DIR = UI_DIR / "dist"

if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from core.llm import (  # noqa: E402
    API_KEY,
    DEFAULT_MODEL,
    EMBEDDING_MODEL,
    conversation_memory,
    memory_store,
    stream_llm,
)

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = int(os.getenv("RUA_UI_PORT", "8000"))

_chat_lock = threading.Lock()
_server_state: dict[str, Any] = {"last_prompt": None}


def _access_token() -> str | None:
    return os.getenv("RUA_ACCESS_TOKEN") or None


def _is_production() -> bool:
    return os.getenv("RUA_ENV", "").strip().lower() == "production"


def _request_authorized() -> bool:
    token = _access_token()
    if token is None:
        return True
    supplied = request.headers.get("X-RUA-Token", "")
    return hmac.compare_digest(supplied.encode(), token.encode())


def _format_sse(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def _read_messages(limit: int = 80) -> list[dict[str, Any]]:
    bounded_limit = max(1, min(limit, 200))
    return memory_store.list_messages(bounded_limit)


def _read_facts(limit: int = 100) -> list[dict[str, Any]]:
    bounded_limit = max(1, min(limit, 300))
    return memory_store.list_facts(bounded_limit)


def _read_counts() -> dict[str, int]:
    return memory_store.counts()


def _latest_user_message() -> tuple[int | None, str | None]:
    return memory_store.latest_user_message()


def _search_relevant_facts(
    query: str, *, exclude_source_message_id: int | None = None, limit: int = 3
) -> tuple[list[dict[str, Any]], str | None]:
    if not query.strip():
        return [], None
    try:
        embedding = conversation_memory._embed(query, "query")
        matches = memory_store.search_facts(
            embedding,
            limit=limit,
            exclude_source_message_id=exclude_source_message_id,
        )
        return (
            [
                {
                    "id": item.id,
                    "fact": item.fact,
                    "distance": round(item.distance, 4),
                }
                for item in matches
            ],
            None,
        )
    except Exception as exc:
        logging.exception("Semantic memory lookup failed during inspection")
        return [], str(exc)


def _finalize_turn(
    prompt: str,
    reply: str,
    thinking: str | None,
) -> dict[str, Any]:
    _server_state["last_prompt"] = prompt
    latest_user_id, _ = _latest_user_message()
    retrieved_facts, _ = _search_relevant_facts(
        prompt, exclude_source_message_id=latest_user_id, limit=3
    )

    return {
        "reply": reply,
        "thinking": thinking,
        "retrieved_facts": retrieved_facts,
    }


def create_app() -> Flask:
    """Create the Flask app serving both RUA APIs and the built React UI."""
    app = Flask(__name__, static_folder=None)

    @app.before_request
    def require_access_token():
        if not request.path.startswith("/api/") or request.path == "/api/health":
            return None
        if _access_token() is None:
            if _is_production():
                return jsonify({"error": "RUA_ACCESS_TOKEN is not configured."}), 503
            return None
        if not _request_authorized():
            return jsonify({"error": "Unauthorized"}), 401
        return None

    @app.get("/api/health")
    def health() -> tuple[Response, int]:
        try:
            counts = _read_counts()
            status = "online"
        except Exception:
            logging.exception("Memory store unreachable during health check")
            counts = {"message_count": 0, "fact_count": 0}
            status = "offline"

        # The counts query runs on every ping (even unauthenticated) so an
        # external uptime check keeps the database out of its idle pause.
        payload = {
            "status": status,
            "model": DEFAULT_MODEL,
            "embedding_model": EMBEDDING_MODEL,
            "api_key_configured": bool(API_KEY),
        }
        if _request_authorized():
            payload.update(counts)
        return jsonify(payload), 200

    @app.get("/api/messages")
    def get_messages() -> tuple[Response, int]:
        limit = request.args.get("limit", default=80, type=int)
        return jsonify({"messages": _read_messages(limit)}), 200

    @app.get("/api/memory")
    def get_memory() -> tuple[Response, int]:
        query = (request.args.get("q") or "").strip()
        include_retrieval = request.args.get("include_retrieval", default="0") == "1"

        latest_user_id, latest_user_text = _latest_user_message()
        effective_query = query or (_server_state["last_prompt"] or latest_user_text or "")

        retrieved_facts: list[dict[str, Any]] = []
        retrieval_error: str | None = None
        if include_retrieval and effective_query:
            exclude_id = None if query else latest_user_id
            retrieved_facts, retrieval_error = _search_relevant_facts(
                effective_query, exclude_source_message_id=exclude_id, limit=3
            )

        recent_history = [
            {"role": item.role, "content": item.content}
            for item in memory_store.recent_messages(limit=6)
        ]

        return (
            jsonify(
                {
                    "facts": _read_facts(),
                    "retrieved_facts": retrieved_facts,
                    "retrieval_error": retrieval_error,
                    "recent_history": recent_history,
                    "query": effective_query or None,
                }
            ),
            200,
        )

    @app.delete("/api/memory")
    def clear_memory() -> tuple[Response, int]:
        try:
            memory_store.clear_all()
            _server_state["last_prompt"] = None
        except Exception:
            logging.exception("Failed to clear RUA memory")
            return jsonify({"error": "Could not clear memory."}), 500
        return jsonify({"cleared": True}), 200

    @app.post("/api/chat/stream")
    def chat_stream() -> Response | tuple[Response, int]:
        payload = request.get_json(silent=True) or {}
        prompt = payload.get("message", "")
        if not isinstance(prompt, str) or not prompt.strip():
            return jsonify({"error": "Message must not be empty."}), 400

        prompt = prompt.strip()

        def generate():
            final_response = None
            with _chat_lock:
                try:
                    for event in stream_llm(prompt):
                        if event.kind == "thinking":
                            yield _format_sse("thinking", {"delta": event.delta})
                        elif event.kind == "content":
                            yield _format_sse("content", {"delta": event.delta})
                        elif event.kind == "done":
                            final_response = event.response

                    if final_response is None:
                        raise RuntimeError("The LLM stream ended without a final response.")

                    result = _finalize_turn(
                        prompt,
                        final_response.content,
                        final_response.thinking,
                    )
                    yield _format_sse("done", result)
                except Exception as exc:
                    logging.exception("Error streaming RUA response")
                    yield _format_sse("error", {"error": str(exc)})

        return Response(
            stream_with_context(generate()),
            mimetype="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )

    @app.get("/")
    @app.get("/<path:asset_path>")
    def serve_frontend(asset_path: str = "") -> Response | tuple[str, int]:
        if asset_path.startswith("api/"):
            return jsonify({"error": "Not found"}), 404

        if not DIST_DIR.exists():
            return (
                "RUA Web UI build not found. Run `npm install && npm run build` inside `UI/`.",
                503,
            )

        candidate = (DIST_DIR / asset_path).resolve()
        if asset_path and candidate.is_file() and candidate.is_relative_to(DIST_DIR.resolve()):
            return send_from_directory(DIST_DIR, asset_path)
        return send_from_directory(DIST_DIR, "index.html", max_age=0)

    return app


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the RUA Web UI server.")
    parser.add_argument("--host", default=DEFAULT_HOST, help="Host interface to bind.")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="Port to listen on.")
    args = parser.parse_args()

    app = create_app()
    print(f"RUA Web UI listening on http://{args.host}:{args.port}")
    app.run(host=args.host, port=args.port, debug=False, threaded=True)


if __name__ == "__main__":
    main()
