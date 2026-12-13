"""Server-side tool integrations for RUA.

The first tool is Context.dev web search: a natural-language query in, a ranked
list of web results out, optionally scraped to clean Markdown for grounding.
The API key is read from ``CONTEXT_DEV_API_KEY`` and never leaves the process.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, Sequence

from context.dev import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AuthenticationError,
    ContextDev,
    RateLimitError,
)
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

DEFAULT_NUM_RESULTS = 6
MAX_NUM_RESULTS = 100
MAX_QUERY_CHARACTERS = 500
MAX_DOMAINS = 100
DEFAULT_TIMEOUT_SECONDS = 20.0
CACHE_TTL_SECONDS = 600
CACHE_MAX_ENTRIES = 64
TOOL_MAX_RESULTS = 5
TOOL_MAX_MARKDOWN_CHARACTERS = 4_000

Freshness = Literal["last_24_hours", "last_week", "last_month", "last_year"]
FRESHNESS_VALUES: tuple[Freshness, ...] = (
    "last_24_hours",
    "last_week",
    "last_month",
    "last_year",
)


class WebSearchError(RuntimeError):
    """A web search that could not be completed."""


class WebSearchNotConfigured(WebSearchError):
    """``CONTEXT_DEV_API_KEY`` is missing from the environment."""


@dataclass(frozen=True)
class WebResult:
    """One ranked result from a web search."""

    title: str
    url: str
    snippet: str
    relevance: str
    markdown: str | None = None


WEB_SEARCH_TOOL: dict[str, Any] = {
    "type": "function",
    "function": {
        "name": "search_web",
        "description": (
            "Search the live web for current information. Use this before answering "
            "whenever the answer depends on facts you cannot verify from memory: "
            "news, releases, prices, schedules, documentation, people, or anything "
            "that may have changed recently. Returns ranked results with titles, "
            "URLs, snippets, and optionally each page's Markdown."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": (
                        "Natural-language search query. Supports operators such as "
                        "site:, -site:, inurl:, intitle:, quoted phrases, and OR."
                    ),
                    "minLength": 1,
                    "maxLength": MAX_QUERY_CHARACTERS,
                },
                "num_results": {
                    "type": "integer",
                    "description": "How many results to return. Defaults to 6.",
                    "minimum": 1,
                    "maximum": 10,
                },
                "include_domains": {
                    "type": "array",
                    "description": "Only return results from these domains.",
                    "items": {"type": "string"},
                    "maxItems": 20,
                },
                "exclude_domains": {
                    "type": "array",
                    "description": "Leave out results from these domains.",
                    "items": {"type": "string"},
                    "maxItems": 20,
                },
                "freshness": {
                    "type": "string",
                    "description": "Restrict results to content published in this window.",
                    "enum": list(FRESHNESS_VALUES),
                },
                "scrape": {
                    "type": "boolean",
                    "description": (
                        "Scrape each result page to clean Markdown. Slower and uses "
                        "one extra credit per page; leave off for links and snippets."
                    ),
                },
            },
            "required": ["query"],
            "additionalProperties": False,
        },
    },
}


_client_state: tuple[str, ContextDev] | None = None
_client_lock = threading.Lock()

_cache: dict[str, tuple[float, tuple[WebResult, ...]]] = {}
_cache_lock = threading.Lock()


def _api_key() -> str:
    key = os.getenv("CONTEXT_DEV_API_KEY", "").strip()
    if not key:
        raise WebSearchNotConfigured(
            "CONTEXT_DEV_API_KEY is not set. Add the Context.dev key to the "
            "server environment to enable web search."
        )
    return key


def _get_client() -> ContextDev:
    """Return a process-wide Context.dev client for the current key."""
    global _client_state
    key = _api_key()
    with _client_lock:
        if _client_state is None or _client_state[0] != key:
            _client_state = (key, ContextDev(api_key=key))
        return _client_state[1]


def _validate(
    query: str,
    num_results: int,
    include_domains: Sequence[str] | None,
    exclude_domains: Sequence[str] | None,
    freshness: str | None,
) -> tuple[str, int, list[str], list[str], str | None]:
    if not isinstance(query, str) or not query.strip():
        raise ValueError("query must be a non-empty string")
    normalized_query = " ".join(query.split())
    if len(normalized_query) > MAX_QUERY_CHARACTERS:
        raise ValueError(
            f"query must be at most {MAX_QUERY_CHARACTERS} characters"
        )
    if isinstance(num_results, bool) or not isinstance(num_results, int):
        raise ValueError("num_results must be an integer")
    if not 1 <= num_results <= MAX_NUM_RESULTS:
        raise ValueError(f"num_results must be between 1 and {MAX_NUM_RESULTS}")
    if freshness is not None and freshness not in FRESHNESS_VALUES:
        raise ValueError(
            "freshness must be one of " + ", ".join(FRESHNESS_VALUES)
        )
    return (
        normalized_query,
        num_results,
        _normalize_domains(include_domains, "include_domains"),
        _normalize_domains(exclude_domains, "exclude_domains"),
        freshness,
    )


def _normalize_domains(domains: Sequence[str] | None, label: str) -> list[str]:
    if domains is None:
        return []
    if isinstance(domains, str) or not isinstance(domains, Sequence):
        raise ValueError(f"{label} must be a list of domains")
    normalized = [item.strip() for item in domains if isinstance(item, str) and item.strip()]
    if len(normalized) > MAX_DOMAINS:
        raise ValueError(f"{label} must have at most {MAX_DOMAINS} entries")
    return normalized


def _cache_key(
    query: str,
    num_results: int,
    include_domains: list[str],
    exclude_domains: list[str],
    freshness: str | None,
    scrape: bool,
) -> str:
    return json.dumps(
        [
            query,
            num_results,
            sorted(include_domains),
            sorted(exclude_domains),
            freshness,
            scrape,
        ]
    )


def _read_cache(key: str) -> tuple[WebResult, ...] | None:
    with _cache_lock:
        entry = _cache.get(key)
        if entry is None:
            return None
        expires_at, results = entry
        if expires_at <= time.monotonic():
            del _cache[key]
            return None
        return results


def _write_cache(key: str, results: tuple[WebResult, ...]) -> None:
    with _cache_lock:
        if len(_cache) >= CACHE_MAX_ENTRIES:
            oldest = min(_cache, key=lambda item: _cache[item][0])
            del _cache[oldest]
        _cache[key] = (time.monotonic() + CACHE_TTL_SECONDS, results)


def clear_cache() -> None:
    """Drop cached searches, for tests or a caller that needs fresh data."""
    with _cache_lock:
        _cache.clear()


def search_web(
    query: str,
    *,
    num_results: int = DEFAULT_NUM_RESULTS,
    include_domains: Sequence[str] | None = None,
    exclude_domains: Sequence[str] | None = None,
    freshness: str | None = None,
    scrape: bool = False,
) -> tuple[WebResult, ...]:
    """Run a ranked web search, optionally scraping each page to Markdown."""
    query, num_results, include, exclude, freshness = _validate(
        query, num_results, include_domains, exclude_domains, freshness
    )
    key = _cache_key(query, num_results, include, exclude, freshness, scrape)
    cached = _read_cache(key)
    if cached is not None:
        return cached

    request: dict[str, Any] = {
        "query": query,
        "num_results": num_results,
        "timeout": DEFAULT_TIMEOUT_SECONDS,
    }
    if include:
        request["include_domains"] = include
    if exclude:
        request["exclude_domains"] = exclude
    if freshness:
        request["freshness"] = freshness
    if scrape:
        # Grounding should not reuse a months-old scrape.
        request["markdown_options"] = {
            "enabled": True,
            "use_main_content_only": True,
            "max_age_ms": 0,
        }

    try:
        response = _get_client().web.search(**request)
    except WebSearchError:
        raise
    except AuthenticationError as exc:
        raise WebSearchError(
            "Context.dev rejected CONTEXT_DEV_API_KEY. Check the key and try again."
        ) from exc
    except RateLimitError as exc:
        raise WebSearchError(
            "Context.dev rate limit reached. Try again shortly."
        ) from exc
    except APITimeoutError as exc:
        raise WebSearchError("The Context.dev request timed out.") from exc
    except APIConnectionError as exc:
        raise WebSearchError("Could not reach Context.dev.") from exc
    except APIStatusError as exc:
        raise WebSearchError(
            f"Context.dev request failed with status {exc.status_code}."
        ) from exc

    results = tuple(
        WebResult(
            title=item.title,
            url=item.url,
            snippet=item.description,
            relevance=item.relevance,
            markdown=(
                item.markdown.markdown
                if scrape and item.markdown.code == "SUCCESS"
                else None
            ),
        )
        for item in response.results
    )
    _write_cache(key, results)
    return results


def format_results_for_model(
    results: Sequence[WebResult],
    *,
    limit: int = TOOL_MAX_RESULTS,
    max_markdown_characters: int = TOOL_MAX_MARKDOWN_CHARACTERS,
) -> str:
    """Serialize results for a tool message, trimming page text."""
    payload: list[dict[str, Any]] = []
    for result in results[:limit]:
        entry: dict[str, Any] = {
            "title": result.title,
            "url": result.url,
            "snippet": result.snippet,
            "relevance": result.relevance,
        }
        if result.markdown:
            text = result.markdown
            if len(text) > max_markdown_characters:
                text = text[:max_markdown_characters] + "\n[truncated]"
            entry["markdown"] = text
        payload.append(entry)
    return json.dumps({"results": payload}, ensure_ascii=False)


def run_search_tool(arguments: dict[str, Any]) -> str:
    """Execute a ``search_web`` tool call and always return a JSON string."""
    try:
        results = search_web(
            str(arguments.get("query", "")),
            num_results=_coerce_int(arguments.get("num_results")),
            include_domains=_coerce_domains(arguments.get("include_domains")),
            exclude_domains=_coerce_domains(arguments.get("exclude_domains")),
            freshness=_coerce_freshness(arguments.get("freshness")),
            scrape=arguments.get("scrape") is True,
        )
    except (WebSearchError, ValueError) as exc:
        return json.dumps({"error": str(exc)})
    return format_results_for_model(results)


def _coerce_int(value: Any) -> int:
    if value is None:
        return DEFAULT_NUM_RESULTS
    if isinstance(value, bool):
        return DEFAULT_NUM_RESULTS
    try:
        return int(value)
    except (TypeError, ValueError):
        return DEFAULT_NUM_RESULTS


def _coerce_domains(value: Any) -> list[str] | None:
    if value is None:
        return None
    if isinstance(value, str):
        return [value]
    if isinstance(value, Sequence):
        return [item for item in value if isinstance(item, str)]
    return None


def _coerce_freshness(value: Any) -> str | None:
    return value if isinstance(value, str) and value in FRESHNESS_VALUES else None


def main() -> None:
    parser = argparse.ArgumentParser(description="Run a Context.dev web search.")
    parser.add_argument("query", help="Natural-language search query.")
    parser.add_argument("--num", type=int, default=DEFAULT_NUM_RESULTS)
    parser.add_argument("--freshness", choices=FRESHNESS_VALUES)
    parser.add_argument("--include", default="", help="Comma-separated domains to keep.")
    parser.add_argument("--exclude", default="", help="Comma-separated domains to drop.")
    parser.add_argument("--scrape", action="store_true", help="Scrape pages to Markdown.")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    try:
        results = search_web(
            args.query,
            num_results=args.num,
            include_domains=_split_domains(args.include),
            exclude_domains=_split_domains(args.exclude),
            freshness=args.freshness,
            scrape=args.scrape,
        )
    except WebSearchError as exc:
        print(f"error: {exc}")
        raise SystemExit(2) from exc

    print(format_results_for_model(results, limit=len(results)))


def _split_domains(value: str) -> list[str] | None:
    domains = [item.strip() for item in value.split(",") if item.strip()]
    return domains or None


if __name__ == "__main__":
    main()
