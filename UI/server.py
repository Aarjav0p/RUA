"""HTTP and SSE backend server bridging RUA core/memory to the Orbital Ops Web UI."""

from __future__ import annotations

import argparse
import hmac
import json
import logging
import math
import os
import sys
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from flask import (
    Flask,
    Response,
    jsonify,
    request,
    send_from_directory,
    stream_with_context,
)

UI_DIR = Path(__file__).resolve().parent
ROOT_DIR = UI_DIR.parent
DIST_DIR = UI_DIR / "dist"

if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from core.llm import (  # noqa: E402
    API_KEY,
    DEFAULT_MODEL,
    EMBEDDING_DIMENSIONS,
    EMBEDDING_MODEL,
    MAX_OUTPUT_TOKENS,
    SYSTEM_PROMPT,
    conversation_memory,
    memory_store,
    stream_llm,
)
from plugins.tools import ClientContext, client_context_scope  # noqa: E402

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = int(os.getenv("RUA_UI_PORT", "8000"))

_chat_lock = threading.Lock()
_state_lock = threading.Lock()
_started_monotonic = time.monotonic()
_server_state: dict[str, Any] = {
    "last_prompt": None,
    "last_retrieved_facts": [],
    "last_retrieval_error": None,
    "latencies": [],
    "turn_tokens": [],
    "session_messages": 0,
    "session_tokens": 0,
}


def _access_token() -> str | None:
    token = os.getenv("RUA_ACCESS_TOKEN", "").strip()
    return token or None


def _is_authenticated() -> bool:
    expected = _access_token()
    if expected is None:
        return True
    supplied = request.headers.get("X-RUA-Token", "")
    if not supplied:
        return False
    return hmac.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8"))


def _format_sse(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def _approx_tokens(text: str) -> int:
    stripped = text.strip()
    if not stripped:
        return 0
    return max(1, math.ceil(len(stripped) / 4))


def _bucket_cumulative_counts(items: list[dict[str, Any]], buckets: int = 6) -> list[int]:
    """Group chronological records into up to 6 cumulative trend points."""
    total = len(items)
    if total == 0:
        return [0]
    if total <= buckets:
        return list(range(1, total + 1))
    return [
        math.ceil(((index + 1) * total) / buckets)
        for index in range(buckets)
    ]


def _percentile(sorted_values: list[float], fraction: float) -> float:
    if not sorted_values:
        return 0.0
    if len(sorted_values) == 1:
        return round(sorted_values[0], 2)
    index = fraction * (len(sorted_values) - 1)
    lower = math.floor(index)
    upper = math.ceil(index)
    if lower == upper:
        return round(sorted_values[lower], 2)
    weight = index - lower
    value = sorted_values[lower] * (1.0 - weight) + sorted_values[upper] * weight
    return round(value, 2)


def _compute_weekly_growth(facts: list[dict[str, Any]]) -> tuple[float, int]:
    """Compute growth percentage and recent-week count from fact timestamps."""
    if not facts:
        return 0.0, 0
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    recent_count = 0
    for item in facts:
        raw_ts = item.get("created_at")
        if not isinstance(raw_ts, str):
            continue
        try:
            ts = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
        except ValueError:
            continue
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        if ts >= cutoff:
            recent_count += 1

    baseline = len(facts) - recent_count
    if baseline <= 0:
        return (100.0 if recent_count > 0 else 0.0), recent_count
    return round((recent_count / baseline) * 100.0, 1), recent_count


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


def _record_turn_telemetry(
    prompt: str,
    reply: str,
    thinking: str | None,
    latency_seconds: float,
    retrieved_facts: list[dict[str, Any]],
    retrieval_error: str | None,
) -> None:
    prompt_tokens = _approx_tokens(prompt)
    reply_tokens = _approx_tokens(reply) + _approx_tokens(thinking or "")
    turn_total = prompt_tokens + reply_tokens
    rounded_latency = round(max(0.01, latency_seconds), 2)

    with _state_lock:
        _server_state["last_prompt"] = prompt
        _server_state["last_retrieved_facts"] = retrieved_facts
        _server_state["last_retrieval_error"] = retrieval_error
        _server_state["latencies"] = (_server_state["latencies"] + [rounded_latency])[-24:]
        _server_state["turn_tokens"] = (_server_state["turn_tokens"] + [turn_total])[-24:]
        _server_state["session_messages"] += 2
        _server_state["session_tokens"] += turn_total


def _build_dashboard_payload() -> dict[str, Any]:
    counts = memory_store.counts()
    messages = memory_store.list_messages(limit=80)
    facts = memory_store.list_facts(limit=100)
    recent_window = memory_store.recent_messages(limit=6)
    _, latest_user_text = memory_store.latest_user_message()

    with _state_lock:
        latencies = list(_server_state["latencies"])
        turn_tokens = list(_server_state["turn_tokens"])
        session_messages = int(_server_state["session_messages"])
        session_tokens = int(_server_state["session_tokens"])
        last_prompt = _server_state["last_prompt"]
        retrieved_facts = list(_server_state["last_retrieved_facts"])
        retrieval_error = _server_state["last_retrieval_error"]

    # list_facts returns newest-first; sort oldest-first for growth curve.
    facts_chronological = list(reversed(facts))
    growth_percent, recent_fact_count = _compute_weekly_growth(facts_chronological)

    sorted_latencies = sorted(latencies)
    avg_latency = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
    p50_latency = _percentile(sorted_latencies, 0.5)
    p95_latency = _percentile(sorted_latencies, 0.95)
    latency_points = latencies[-6:] if latencies else [0.0]

    latest_latency = latencies[-1] if latencies else 0.0
    prev_latency = latencies[-2] if len(latencies) >= 2 else latest_latency
    latency_delta = (
        round(((latest_latency - prev_latency) / prev_latency) * 100.0, 1)
        if prev_latency > 0
        else 0.0
    )

    message_count = int(counts.get("message_count", len(messages)))
    fact_count = int(counts.get("fact_count", len(facts)))
    history_tokens = sum(_approx_tokens(item.content) for item in recent_window)
    context_used = _approx_tokens(SYSTEM_PROMPT) + history_tokens + sum(
        _approx_tokens(item.get("fact", "")) for item in retrieved_facts
    )
    total_tokens_display = session_tokens if session_tokens > 0 else sum(
        _approx_tokens(m.get("content", "")) for m in messages
    )
    token_points = turn_tokens[-6:] if turn_tokens else [
        max(1, _approx_tokens(m.get("content", ""))) for m in messages[-6:]
    ] or [0]

    uptime_seconds = max(1, int(time.monotonic() - _started_monotonic))
    uptime_hours = round(uptime_seconds / 3600.0, 2)

    if retrieved_facts:
        top_distance = float(retrieved_facts[0].get("distance", 0.5))
        retrieval_score = max(0, min(100, round((1.0 - top_distance / 2.0) * 100)))
    elif fact_count > 0:
        retrieval_score = 100
    else:
        retrieval_score = 0

    message_points = _bucket_cumulative_counts(messages)
    fact_points = _bucket_cumulative_counts(facts_chronological)

    ui_messages = [
        {
            "id": str(item["id"]),
            "role": item["role"],
            "content": item["content"],
            "reasoning": item.get("thinking"),
            "createdAt": item.get("created_at"),
            "timestamp": "",
        }
        for item in messages
    ]

    api_configured = bool(API_KEY)
    web_search_configured = bool(os.getenv("CONTEXT_DEV_API_KEY", "").strip())

    return {
        "messages": ui_messages,
        "metrics": [
            {
                "id": "messages",
                "label": "Messages",
                "value": message_count,
                "delta": round((session_messages / max(1, message_count)) * 100.0, 1)
                if session_messages
                else 0.0,
                "points": message_points,
                "status": f"{session_messages} this session",
            },
            {
                "id": "latency",
                "label": "Avg. latency",
                "value": avg_latency,
                "delta": latency_delta,
                "points": latency_points,
                "status": f"{len(latencies)} measured turns"
                if latencies
                else "Awaiting live turn",
            },
            {
                "id": "tokens",
                "label": "Tokens used",
                "value": total_tokens_display,
                "delta": 0.0,
                "points": token_points,
                "status": f"{round((context_used / MAX_OUTPUT_TOKENS) * 100.0, 2)}% context window",
            },
            {
                "id": "memory",
                "label": "Durable facts",
                "value": fact_count,
                "delta": growth_percent,
                "points": fact_points,
                "status": f"{recent_fact_count} in last 7d",
            },
            {
                "id": "uptime",
                "label": "Session uptime",
                "value": uptime_hours,
                "delta": 0.0,
                "points": [max(0.01, round((uptime_hours * (i + 1)) / 6, 2)) for i in range(6)],
                "status": "Always on",
            },
            {
                "id": "retrieval",
                "label": "Retrieval match",
                "value": retrieval_score,
                "delta": 0.0,
                "points": [retrieval_score] if retrieval_score else [0],
                "status": f"Top {len(retrieved_facts)} recalled"
                if retrieved_facts
                else "Semantic recall ready",
            },
        ],
        "session": {
            "assistantState": "idle" if api_configured else "offline",
            "messageCount": message_count,
            "averageLatencySeconds": avg_latency,
            "p50LatencySeconds": p50_latency,
            "p95LatencySeconds": p95_latency,
            "uptimeHours": uptime_hours,
            "uptimeSeconds": uptime_seconds,
        },
        "memory": {
            "factCount": fact_count,
            "episodicMessageCount": len(recent_window),
            "growthPercent": growth_percent,
            "retrievalAccuracyPercent": retrieval_score,
            "facts": facts,
            "retrievedFacts": retrieved_facts,
            "retrievalError": retrieval_error,
            "recentHistory": [
                {"role": item.role, "content": item.content}
                for item in recent_window
            ],
            "query": last_prompt or latest_user_text or None,
        },
        "model": {
            "name": DEFAULT_MODEL,
            "embeddingModel": EMBEDDING_MODEL,
            "embeddingDimensions": EMBEDDING_DIMENSIONS,
            "contextUsed": context_used,
            "contextLimit": MAX_OUTPUT_TOKENS,
            "tokenCount": total_tokens_display,
        },
        "settings": {
            "postgresOnline": True,
            "nvidiaConfigured": api_configured,
            "webSearchConfigured": web_search_configured,
            "authRequired": _access_token() is not None,
            "authenticated": _is_authenticated(),
            "alwaysOn": True,
        },
    }


def create_app() -> Flask:
    """Create the Flask app serving RUA APIs and the built Orbital Ops React UI."""
    app = Flask(__name__, static_folder=None)

    @app.before_request
    def enforce_optional_access_token():
        if not request.path.startswith("/api/"):
            return None
        if request.path == "/api/health":
            return None
        if _access_token() is not None and not _is_authenticated():
            return jsonify({"error": "Unauthorized", "auth_required": True}), 401
        return None

    @app.get("/api/health")
    def health() -> tuple[Response, int]:
        uptime_seconds = max(1, int(time.monotonic() - _started_monotonic))
        authenticated = _is_authenticated()
        auth_required = _access_token() is not None
        try:
            counts = memory_store.counts()
            postgres_online = True
        except Exception:
            logging.exception("Memory store unreachable during health check")
            counts = {"message_count": 0, "fact_count": 0}
            postgres_online = False

        status = "online" if postgres_online else "offline"
        payload: dict[str, Any] = {
            "status": status,
            "postgres_online": postgres_online,
            "model": DEFAULT_MODEL,
            "embedding_model": EMBEDDING_MODEL,
            "embedding_dimensions": EMBEDDING_DIMENSIONS,
            "api_key_configured": bool(API_KEY),
            "web_search_configured": bool(os.getenv("CONTEXT_DEV_API_KEY", "").strip()),
            "auth_required": auth_required,
            "authenticated": authenticated,
            "uptime_seconds": uptime_seconds,
        }
        if authenticated:
            payload.update(counts)
        return jsonify(payload), 200

    @app.get("/api/dashboard")
    def dashboard() -> tuple[Response, int]:
        try:
            return jsonify(_build_dashboard_payload()), 200
        except Exception as exc:
            logging.exception("Failed to assemble RUA dashboard snapshot")
            return jsonify({"error": f"Database unavailable: {exc}"}), 503

    @app.get("/api/messages")
    def get_messages() -> tuple[Response, int]:
        limit = request.args.get("limit", default=80, type=int)
        bounded = max(1, min(limit, 200))
        try:
            return jsonify({"messages": memory_store.list_messages(bounded)}), 200
        except Exception as exc:
            logging.exception("Failed to list messages")
            return jsonify({"error": str(exc)}), 503

    @app.get("/api/memory")
    def get_memory() -> tuple[Response, int]:
        query = (request.args.get("q") or "").strip()
        include_retrieval = request.args.get("include_retrieval", default="0") == "1"
        try:
            facts = memory_store.list_facts(limit=100)
            recent_window = memory_store.recent_messages(limit=6)
            latest_user_id, latest_user_text = memory_store.latest_user_message()
        except Exception as exc:
            logging.exception("Failed to inspect memory")
            return jsonify({"error": str(exc)}), 503

        with _state_lock:
            last_prompt = _server_state["last_prompt"]
            cached_retrieved = list(_server_state["last_retrieved_facts"])
            cached_error = _server_state["last_retrieval_error"]

        effective_query = query or (last_prompt or latest_user_text or "")

        if query:
            retrieved_facts, retrieval_error = _search_relevant_facts(query, limit=3)
        elif include_retrieval and effective_query:
            retrieved_facts, retrieval_error = _search_relevant_facts(
                effective_query,
                exclude_source_message_id=latest_user_id,
                limit=3,
            )
        else:
            retrieved_facts, retrieval_error = cached_retrieved, cached_error

        return (
            jsonify(
                {
                    "facts": facts,
                    "retrieved_facts": retrieved_facts,
                    "retrieval_error": retrieval_error,
                    "recent_history": [
                        {"role": item.role, "content": item.content}
                        for item in recent_window
                    ],
                    "query": effective_query or None,
                }
            ),
            200,
        )

    @app.delete("/api/memory")
    def clear_memory() -> tuple[Response, int]:
        try:
            memory_store.clear_all()
        except Exception:
            logging.exception("Failed to clear RUA memory")
            return jsonify({"error": "Could not clear memory."}), 500

        with _state_lock:
            _server_state["last_prompt"] = None
            _server_state["last_retrieved_facts"] = []
            _server_state["last_retrieval_error"] = None
            _server_state["latencies"] = []
            _server_state["turn_tokens"] = []
            _server_state["session_messages"] = 0
            _server_state["session_tokens"] = 0
        return jsonify({"cleared": True}), 200

    @app.post("/api/chat/stream")
    def chat_stream() -> Response | tuple[Response, int]:
        payload = request.get_json(silent=True) or {}
        prompt = payload.get("message", "")
        if not isinstance(prompt, str) or not prompt.strip():
            return jsonify({"error": "Message must not be empty."}), 400

        prompt = prompt.strip()
        raw_client_context = payload.get("client_context")
        if raw_client_context is None:
            raw_client_context = payload.get("clientContext")
        client_context = ClientContext.from_payload(raw_client_context)

        def generate():
            final_response = None
            turn_start = time.perf_counter()
            with _chat_lock:
                try:
                    with client_context_scope(client_context):
                        for event in stream_llm(prompt):
                            if event.kind == "thinking":
                                yield _format_sse("thinking", {"delta": event.delta})
                            elif event.kind == "content":
                                yield _format_sse("content", {"delta": event.delta})
                            elif event.kind == "done":
                                final_response = event.response

                    if final_response is None:
                        raise RuntimeError(
                            "The LLM stream ended without a final response."
                        )

                    elapsed = time.perf_counter() - turn_start
                    latest_user_id, _ = memory_store.latest_user_message()
                    retrieved_facts, retrieval_error = _search_relevant_facts(
                        prompt, exclude_source_message_id=latest_user_id, limit=3
                    )
                    _record_turn_telemetry(
                        prompt,
                        final_response.content,
                        final_response.thinking,
                        elapsed,
                        retrieved_facts,
                        retrieval_error,
                    )
                    counts = memory_store.counts()
                    yield _format_sse(
                        "done",
                        {
                            "reply": final_response.content,
                            "thinking": final_response.thinking,
                            "retrieved_facts": retrieved_facts,
                            "latency_seconds": round(elapsed, 2),
                            "counts": counts,
                        },
                    )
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

    @app.route(
        "/api/<path:_unused>",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )
    def unknown_api_route(_unused: str) -> tuple[Response, int]:
        return jsonify({"error": "Not found"}), 404

    @app.get("/")
    @app.get("/<path:asset_path>")
    def serve_frontend(asset_path: str = "") -> Response | tuple[Any, int]:
        if asset_path.startswith("api/"):
            return jsonify({"error": "Not found"}), 404

        if not DIST_DIR.exists():
            return (
                "RUA Web UI build not found. Run `npm install && npm run build` inside `UI/`.",
                503,
            )

        dist_root = DIST_DIR.resolve()
        if asset_path:
            candidate = (DIST_DIR / asset_path).resolve()
            if candidate.is_file() and candidate.is_relative_to(dist_root):
                return send_from_directory(DIST_DIR, asset_path)
        return send_from_directory(DIST_DIR, "index.html", max_age=0)

    return app


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the RUA Web UI server.")
    parser.add_argument("--host", default=DEFAULT_HOST, help="Host interface to bind.")
    parser.add_argument(
        "--port", type=int, default=DEFAULT_PORT, help="Port to listen on."
    )
    args = parser.parse_args()

    app = create_app()
    print(f"RUA Web UI listening on http://{args.host}:{args.port}")
    app.run(host=args.host, port=args.port, debug=False, threaded=True)


if __name__ == "__main__":
    main()
