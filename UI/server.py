"""Local HTTP and SSE server for the RUA Web UI."""

from __future__ import annotations

import argparse
import hmac
import json
import logging
import os
import sys
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from flask import Flask, Response, g, jsonify, request, send_from_directory, stream_with_context

UI_DIR = Path(__file__).resolve().parent
ROOT_DIR = UI_DIR.parent
DIST_DIR = UI_DIR / "dist"

if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from core.llm import (  # noqa: E402
    API_KEY,
    DEFAULT_MODEL,
    EMBEDDING_MODEL,
    build_guest_memory,
    conversation_memory,
    guest_access_store,
    memory_store,
    stream_llm,
)
from memory.guest import GuestToken  # noqa: E402

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = int(os.getenv("RUA_UI_PORT", "8000"))

_chat_lock = threading.Lock()
_server_state: dict[str, Any] = {"last_prompt": None}

GUEST_ROUTES = frozenset(
    {"/api/session", "/api/messages", "/api/chat/stream"}
)


def _access_token() -> str | None:
    return os.getenv("RUA_ACCESS_TOKEN") or None


def _is_production() -> bool:
    return os.getenv("RUA_ENV", "").strip().lower() == "production"


@dataclass(frozen=True)
class Principal:
    """Who is making the request: the owner or a guest token holder."""

    role: str
    token: GuestToken | None = None


def resolve_principal() -> Principal | None:
    """Resolve the caller from the X-RUA-Token header, or None when unknown."""
    owner_token = _access_token()
    if owner_token is None:
        return Principal("owner")

    supplied = request.headers.get("X-RUA-Token", "")
    if not supplied:
        return None
    if hmac.compare_digest(supplied.encode(), owner_token.encode()):
        return Principal("owner")

    guest_token = guest_access_store.find_live_by_hash(
        guest_access_store.hash_token(supplied)
    )
    if guest_token is None:
        return None
    return Principal("guest", guest_token)


def _current_principal() -> Principal:
    """The principal resolved for this request by before_request."""
    principal = getattr(g, "rua_principal", None)
    if principal is None:
        return Principal("owner")
    return principal


def _is_owner() -> bool:
    return _current_principal().role == "owner"


def _guest_memory(principal: Principal):
    """The token-scoped memory store for a guest principal."""
    assert principal.token is not None
    return build_guest_memory(principal.token.id)


def _remaining_seconds(expires_at: datetime) -> int:
    now = datetime.now(timezone.utc)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return max(0, int((expires_at - now).total_seconds()))


def _token_record(token: Any) -> dict[str, Any]:
    """A serializable view of a guest token, including the raw value."""
    expires_at = token.expires_at
    created_at = token.created_at
    return {
        "id": int(token.id),
        "label": token.label,
        "token": token.token,
        "expires_at": expires_at.isoformat(),
        "created_at": created_at.isoformat(),
        "remaining_seconds": _remaining_seconds(expires_at),
    }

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


def _finalize_guest_turn(
    guest_memory: Any,
    prompt: str,
    reply: str,
    thinking: str | None,
) -> dict[str, Any]:
    """Finish a guest turn without reading or writing owner state."""
    guest_store = guest_memory.store
    latest_user_id, _ = guest_store.latest_user_message()
    retrieved_facts: list[dict[str, Any]] = []
    try:
        embedding = conversation_memory._embed(prompt, "query")
        matches = guest_store.search_facts(
            embedding,
            limit=3,
            exclude_source_message_id=latest_user_id,
        )
        retrieved_facts = [
            {"id": item.id, "fact": item.fact, "distance": round(item.distance, 4)}
            for item in matches
        ]
    except Exception:
        logging.exception("Guest semantic memory lookup failed")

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
        if not request.path.startswith("/api/"):
            return None
        if _access_token() is None:
            if request.path != "/api/health" and _is_production():
                return jsonify({"error": "RUA_ACCESS_TOKEN is not configured."}), 503
            return None
        principal = resolve_principal()
        if request.path == "/api/health":
            # Health stays public, but it still needs to know whether the
            # caller is the owner before exposing counts.
            g.rua_principal = principal or Principal("none")
            return None
        if principal is None:
            return jsonify({"error": "Unauthorized"}), 401
        if principal.role == "guest" and request.path not in GUEST_ROUTES:
            return jsonify({"error": "Guest access is read-only."}), 403
        g.rua_principal = principal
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
        if _is_owner():
            payload.update(counts)
        return jsonify(payload), 200

    @app.get("/api/messages")
    def get_messages() -> tuple[Response, int]:
        limit = request.args.get("limit", default=80, type=int)
        principal = _current_principal()
        if principal.role == "guest":
            guest_store = _guest_memory(principal).store
            return jsonify({"messages": guest_store.list_messages(limit)}), 200
        return jsonify({"messages": _read_messages(limit)}), 200

    @app.get("/api/session")
    def get_session() -> tuple[Response, int]:
        principal = _current_principal()
        if principal.role == "owner":
            return jsonify({"role": "owner"}), 200
        token = principal.token
        assert token is not None
        return (
            jsonify(
                {
                    "role": "guest",
                    "label": token.label,
                    "expires_at": token.expires_at.isoformat(),
                    "remaining_seconds": _remaining_seconds(token.expires_at),
                }
            ),
            200,
        )

    @app.get("/api/tokens")
    def list_tokens() -> tuple[Response, int]:
        tokens = [_token_record(token) for token in guest_access_store.list_tokens()]
        return (
            jsonify(
                {
                    "tokens": tokens,
                    "server_now": datetime.now(timezone.utc).isoformat(),
                }
            ),
            200,
        )

    @app.post("/api/tokens")
    def create_token() -> tuple[Response, int]:
        payload = request.get_json(silent=True) or {}
        label = payload.get("label")
        if label is not None and not isinstance(label, str):
            return jsonify({"error": "Label must be text."}), 400

        ttl_minutes = payload.get("ttl_minutes", 30)
        if isinstance(ttl_minutes, bool) or not isinstance(ttl_minutes, int):
            return jsonify({"error": "TTL must be a number of minutes."}), 400
        if ttl_minutes < 1 or ttl_minutes > 1440:
            return (
                jsonify({"error": "TTL must be between 1 and 1440 minutes."}),
                400,
            )

        try:
            raw, token = guest_access_store.create_token(label, ttl_minutes)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        return jsonify({"token": raw, "record": _token_record(token)}), 201

    @app.delete("/api/tokens/<int:token_id>")
    def revoke_token(token_id: int) -> tuple[Response, int]:
        if not guest_access_store.revoke(token_id):
            return jsonify({"error": "Token not found."}), 404
        return jsonify({"revoked": True}), 200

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
        principal = _current_principal()
        is_guest = principal.role == "guest"
        guest_memory = _guest_memory(principal) if is_guest else None

        def generate():
            final_response = None
            with _chat_lock:
                try:
                    for event in stream_llm(prompt, memory=guest_memory):
                        if event.kind == "thinking":
                            yield _format_sse("thinking", {"delta": event.delta})
                        elif event.kind == "content":
                            yield _format_sse("content", {"delta": event.delta})
                        elif event.kind == "done":
                            final_response = event.response

                    if final_response is None:
                        raise RuntimeError("The LLM stream ended without a final response.")

                    if is_guest:
                        result = _finalize_guest_turn(
                            guest_memory,
                            prompt,
                            final_response.content,
                            final_response.thinking,
                        )
                    else:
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
