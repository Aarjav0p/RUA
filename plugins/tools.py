"""Server-side tool integrations for RUA.

Provides Context.dev web search (`search_web`) alongside live timezone-aware
date/time (`get_current_time`) and client-backed location lookup
(`get_current_location`).
"""

from __future__ import annotations

import argparse
import contextlib
import contextvars
import json
import math
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone as dt_timezone
from pathlib import Path
from typing import Any, Iterator, Literal, Sequence
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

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
GEOCODE_TIMEOUT_SECONDS = 6.0
GEOCODE_URL = "https://nominatim.openstreetmap.org/reverse"
GEOCODE_USER_AGENT = "RUA/1.0 (personal-assistant; reverse-geocode)"

GeolocationStatus = Literal[
    "granted",
    "denied",
    "prompt",
    "not_shared",
    "unavailable",
    "error",
]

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
            "Search the live web for current information. Use it whenever you judge "
            "that a search would improve your answer: news, releases, prices, "
            "schedules, documentation, people, or anything that may have changed "
            "recently. Returns ranked results with titles, URLs, snippets, and "
            "optionally each page's Markdown."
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

GET_CURRENT_TIME_TOOL: dict[str, Any] = {
    "type": "function",
    "function": {
        "name": "get_current_time",
        "description": (
            "Get the exact live current date, time, weekday, and UTC offset from the "
            "system clock for the user's timezone or a specific IANA timezone. Use "
            "this instead of search_web whenever asked for the current date or time."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "timezone": {
                    "type": "string",
                    "description": (
                        "Optional IANA timezone name (for example 'Asia/Kolkata', "
                        "'America/New_York', or 'UTC'). Omit to use the user's "
                        "current client timezone."
                    ),
                },
            },
            "additionalProperties": False,
        },
    },
}

GET_CURRENT_LOCATION_TOOL: dict[str, Any] = {
    "type": "function",
    "function": {
        "name": "get_current_location",
        "description": (
            "Get the user's current city/region location from shared browser "
            "geolocation (or report its permission/timezone fallback when browser "
            "location has not been shared)."
        ),
        "parameters": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
}

ALL_TOOLS: tuple[dict[str, Any], ...] = (
    WEB_SEARCH_TOOL,
    GET_CURRENT_TIME_TOOL,
    GET_CURRENT_LOCATION_TOOL,
)


@dataclass(frozen=True)
class ClientContext:
    """Per-request client timezone and optional browser geolocation coordinates."""

    source: Literal["web", "cli"] = "web"
    timezone: str | None = None
    locale: str | None = None
    geolocation_status: GeolocationStatus = "not_shared"
    latitude: float | None = None
    longitude: float | None = None
    accuracy_meters: float | None = None

    @classmethod
    def from_payload(cls, raw: Any) -> "ClientContext":
        """Normalize untrusted JSON client_context payload into safe fields."""
        if not isinstance(raw, dict):
            return cls()

        tz_name: str | None = None
        raw_tz = raw.get("timezone")
        if isinstance(raw_tz, str):
            candidate = raw_tz.strip()
            if candidate and len(candidate) <= 80:
                try:
                    ZoneInfo(candidate)
                    tz_name = candidate
                except ZoneInfoNotFoundError:
                    tz_name = None

        locale: str | None = None
        raw_locale = raw.get("locale")
        if isinstance(raw_locale, str):
            cleaned_locale = raw_locale.strip()
            if cleaned_locale and len(cleaned_locale) <= 32:
                locale = cleaned_locale

        geo_raw = raw.get("geolocation")
        geo_status: GeolocationStatus = "not_shared"
        lat: float | None = None
        lon: float | None = None
        accuracy: float | None = None
        if isinstance(geo_raw, dict):
            raw_status = geo_raw.get("status")
            if raw_status in (
                "granted",
                "denied",
                "prompt",
                "not_shared",
                "unavailable",
                "error",
            ):
                geo_status = raw_status
            raw_lat = geo_raw.get("latitude")
            raw_lon = geo_raw.get("longitude")
            if (
                isinstance(raw_lat, (int, float))
                and not isinstance(raw_lat, bool)
                and isinstance(raw_lon, (int, float))
                and not isinstance(raw_lon, bool)
                and math.isfinite(raw_lat)
                and math.isfinite(raw_lon)
                and -90.0 <= raw_lat <= 90.0
                and -180.0 <= raw_lon <= 180.0
            ):
                lat = float(raw_lat)
                lon = float(raw_lon)
                geo_status = "granted"
            raw_acc = geo_raw.get("accuracy_meters", geo_raw.get("accuracyMeters"))
            if (
                isinstance(raw_acc, (int, float))
                and not isinstance(raw_acc, bool)
                and math.isfinite(raw_acc)
                and raw_acc >= 0.0
            ):
                accuracy = float(raw_acc)

        return cls(
            source="web",
            timezone=tz_name,
            locale=locale,
            geolocation_status=geo_status,
            latitude=lat,
            longitude=lon,
            accuracy_meters=accuracy,
        )


_client_context_var: contextvars.ContextVar[ClientContext | None] = (
    contextvars.ContextVar("rua_client_context", default=None)
)


@contextlib.contextmanager
def client_context_scope(context: ClientContext | None) -> Iterator[None]:
    """Bind per-turn client location/timezone context across tool execution."""
    token = _client_context_var.set(context)
    try:
        yield
    finally:
        _client_context_var.reset(token)


def current_client_context() -> ClientContext | None:
    """Return the active turn's client context, if any."""
    return _client_context_var.get()


_client_state: tuple[str, ContextDev] | None = None
_client_lock = threading.Lock()

_cache: dict[str, tuple[float, tuple[WebResult, ...]]] = {}
_cache_lock = threading.Lock()

_geocode_cache: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}
_geocode_lock = threading.Lock()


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
    with _geocode_lock:
        _geocode_cache.clear()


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


def _format_utc_offset(moment: datetime) -> str:
    offset = moment.utcoffset()
    if offset is None:
        return "+00:00"
    total_minutes = int(offset.total_seconds() // 60)
    sign = "+" if total_minutes >= 0 else "-"
    hours, minutes = divmod(abs(total_minutes), 60)
    return f"{sign}{hours:02d}:{minutes:02d}"


def get_current_time(
    timezone_name: str | None = None,
    *,
    client_context: ClientContext | None = None,
) -> dict[str, Any]:
    """Return live UTC and localized date/time details."""
    ctx = client_context if client_context is not None else current_client_context()
    now_utc = datetime.now(dt_timezone.utc)

    source: str
    if timezone_name is not None and timezone_name.strip():
        requested_tz = timezone_name.strip()
        try:
            zone = ZoneInfo(requested_tz)
        except ZoneInfoNotFoundError:
            return {"error": f"Unknown IANA timezone: {requested_tz}"}
        local_dt = now_utc.astimezone(zone)
        resolved_tz = requested_tz
        source = "requested_timezone"
    elif ctx is not None and ctx.timezone:
        try:
            zone = ZoneInfo(ctx.timezone)
        except ZoneInfoNotFoundError:
            return {"error": f"Unknown client timezone: {ctx.timezone}"}
        local_dt = now_utc.astimezone(zone)
        resolved_tz = ctx.timezone
        source = "client_timezone"
    elif ctx is not None and ctx.source == "cli":
        local_dt = now_utc.astimezone()
        tzinfo = local_dt.tzinfo
        resolved_tz = getattr(tzinfo, "key", None) or local_dt.tzname() or "local"
        source = "local_cli_clock"
    else:
        local_dt = now_utc
        resolved_tz = "UTC"
        source = "server_utc_fallback"

    return {
        "timezone": resolved_tz,
        "source": source,
        "date": local_dt.strftime("%Y-%m-%d"),
        "time": local_dt.strftime("%H:%M:%S"),
        "time_12h": local_dt.strftime("%I:%M:%S %p").lstrip("0"),
        "weekday": local_dt.strftime("%A"),
        "utc_offset": _format_utc_offset(local_dt),
        "iso": local_dt.isoformat(timespec="seconds"),
        "utc_iso": now_utc.isoformat(timespec="seconds"),
    }


def run_time_tool(
    arguments: dict[str, Any],
    *,
    client_context: ClientContext | None = None,
) -> str:
    """Execute a ``get_current_time`` tool call and return a JSON string."""
    raw_tz = arguments.get("timezone")
    if raw_tz is not None and not isinstance(raw_tz, str):
        return json.dumps({"error": "timezone must be a string"})
    return json.dumps(
        get_current_time(raw_tz, client_context=client_context),
        ensure_ascii=False,
    )


def _fetch_reverse_geocode_json(lat: float, lon: float) -> dict[str, Any]:
    params = urllib.parse.urlencode(
        {
            "format": "jsonv2",
            "lat": f"{lat:.5f}",
            "lon": f"{lon:.5f}",
            "zoom": "10",
            "addressdetails": "1",
            "accept-language": "en",
        }
    )
    req = urllib.request.Request(
        f"{GEOCODE_URL}?{params}",
        headers={"User-Agent": GEOCODE_USER_AGENT},
    )
    with urllib.request.urlopen(req, timeout=GEOCODE_TIMEOUT_SECONDS) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _reverse_geocode(lat: float, lon: float) -> dict[str, Any]:
    cache_key = (round(lat, 3), round(lon, 3))
    now_mono = time.monotonic()
    with _geocode_lock:
        entry = _geocode_cache.get(cache_key)
        if entry is not None and entry[0] > now_mono:
            return dict(entry[1])

    raw = _fetch_reverse_geocode_json(lat, lon)
    address = raw.get("address") if isinstance(raw, dict) else None
    if not isinstance(address, dict):
        address = {}

    city = (
        address.get("city")
        or address.get("town")
        or address.get("village")
        or address.get("municipality")
        or address.get("city_district")
        or address.get("state_district")
        or address.get("county")
    )
    state = address.get("state") or address.get("region")
    country = address.get("country")
    country_code = address.get("country_code")
    parts = [part for part in (city, state, country) if isinstance(part, str) and part.strip()]
    display_name = ", ".join(parts) or (
        raw.get("display_name") if isinstance(raw.get("display_name"), str) else None
    )

    resolved: dict[str, Any] = {}
    if city:
        resolved["city"] = city
    if state:
        resolved["state"] = state
    if country:
        resolved["country"] = country
    if country_code:
        resolved["country_code"] = str(country_code).lower()
    if display_name:
        resolved["display_name"] = display_name

    with _geocode_lock:
        if len(_geocode_cache) >= CACHE_MAX_ENTRIES:
            oldest = min(_geocode_cache, key=lambda item: _geocode_cache[item][0])
            del _geocode_cache[oldest]
        _geocode_cache[cache_key] = (now_mono + CACHE_TTL_SECONDS, resolved)
    return resolved


def get_current_location(
    *,
    client_context: ClientContext | None = None,
) -> dict[str, Any]:
    """Return user location from browser geolocation or explain the fallback."""
    ctx = client_context if client_context is not None else current_client_context()

    if ctx is not None and ctx.latitude is not None and ctx.longitude is not None:
        payload: dict[str, Any] = {
            "location_available": True,
            "source": "browser_geolocation",
            "latitude": round(ctx.latitude, 4),
            "longitude": round(ctx.longitude, 4),
        }
        if ctx.accuracy_meters is not None:
            payload["accuracy_meters"] = round(ctx.accuracy_meters)
        if ctx.timezone:
            payload["timezone"] = ctx.timezone
        if ctx.locale:
            payload["locale"] = ctx.locale
        try:
            payload.update(_reverse_geocode(ctx.latitude, ctx.longitude))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as exc:
            payload["geocode_error"] = f"Reverse geocoding failed: {exc}"
        return payload

    if ctx is not None and ctx.source == "cli":
        local_dt = datetime.now(dt_timezone.utc).astimezone()
        tz_key = getattr(local_dt.tzinfo, "key", None) or local_dt.tzname() or "local"
        return {
            "location_available": False,
            "source": "cli",
            "timezone": tz_key,
            "note": (
                "Exact geolocation requires browser Geolocation in the Web UI. "
                "Only the local machine timezone is available in terminal CLI."
            ),
        }

    status: str = ctx.geolocation_status if ctx is not None else "not_shared"
    fallback: dict[str, Any] = {
        "location_available": False,
        "source": "timezone_fallback" if (ctx and ctx.timezone) else "unavailable",
        "permission_state": status,
    }
    if ctx is not None and ctx.timezone:
        fallback["timezone"] = ctx.timezone
    if ctx is not None and ctx.locale:
        fallback["locale"] = ctx.locale
    if status == "denied":
        fallback["note"] = (
            "Browser geolocation permission was denied; only browser timezone is available."
        )
    elif status in ("unavailable", "error"):
        fallback["note"] = (
            "Browser geolocation could not be determined; only browser timezone is available."
        )
    else:
        fallback["note"] = (
            "The user has not shared browser geolocation yet. Ask them to click "
            "the location control in RUA or share their city."
        )
    return fallback


def run_location_tool(
    arguments: dict[str, Any],
    *,
    client_context: ClientContext | None = None,
) -> str:
    """Execute a ``get_current_location`` tool call and return a JSON string."""
    _ = arguments
    return json.dumps(
        get_current_location(client_context=client_context),
        ensure_ascii=False,
    )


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
