import json
import os
import unittest
from types import SimpleNamespace
from unittest import mock

import httpx

from context.dev import APIStatusError, AuthenticationError, RateLimitError

import plugins.tools as tools


def make_result(
    *,
    title: str = "Example",
    url: str = "https://example.com",
    description: str = "Snippet",
    relevance: str = "high",
    markdown: str | None = None,
    code: str = "SUCCESS",
):
    return SimpleNamespace(
        title=title,
        url=url,
        description=description,
        relevance=relevance,
        markdown=SimpleNamespace(code=code, markdown=markdown),
    )


class FakeClient:
    def __init__(self, results=None, error: Exception | None = None) -> None:
        self.calls: list[dict] = []
        self._results = results or []
        self._error = error
        self.web = SimpleNamespace(search=self._search)

    def _search(self, **kwargs):
        self.calls.append(kwargs)
        if self._error is not None:
            raise self._error
        return SimpleNamespace(results=self._results)


class WebSearchTests(unittest.TestCase):
    def setUp(self) -> None:
        tools.clear_cache()
        self.addCleanup(tools.clear_cache)
        self.addCleanup(mock.patch.stopall)

    def install(self, client: FakeClient) -> FakeClient:
        patcher = mock.patch.object(tools, "_get_client", return_value=client)
        patcher.start()
        return client

    def test_normalizes_the_query_and_sends_defaults(self) -> None:
        client = self.install(FakeClient([make_result()]))

        tools.search_web("  latest   AI agents ")

        self.assertEqual(
            client.calls,
            [{"query": "latest AI agents", "num_results": 6, "timeout": 20.0}],
        )

    def test_maps_domain_freshness_and_scrape_options(self) -> None:
        client = self.install(FakeClient([make_result()]))

        tools.search_web(
            "ai",
            num_results=3,
            include_domains=["arxiv.org", " "],
            exclude_domains=["pinterest.com"],
            freshness="last_week",
            scrape=True,
        )

        call = client.calls[0]
        self.assertEqual(call["num_results"], 3)
        self.assertEqual(call["include_domains"], ["arxiv.org"])
        self.assertEqual(call["exclude_domains"], ["pinterest.com"])
        self.assertEqual(call["freshness"], "last_week")
        self.assertEqual(
            call["markdown_options"],
            {"enabled": True, "use_main_content_only": True, "max_age_ms": 0},
        )

    def test_reads_markdown_only_when_scraped_and_successful(self) -> None:
        client = self.install(
            FakeClient(
                [
                    make_result(markdown="# Page", code="SUCCESS"),
                    make_result(url="https://b.test", markdown=None, code="TIMEOUT"),
                ]
            )
        )

        without_scrape = tools.search_web("q")
        self.assertEqual([item.markdown for item in without_scrape], [None, None])

        tools.clear_cache()
        client = self.install(
            FakeClient(
                [
                    make_result(markdown="# Page", code="SUCCESS"),
                    make_result(url="https://b.test", markdown=None, code="TIMEOUT"),
                ]
            )
        )
        with_scrape = tools.search_web("q", scrape=True)

        self.assertEqual(with_scrape[0].markdown, "# Page")
        self.assertIsNone(with_scrape[1].markdown)

    def test_caches_identical_searches(self) -> None:
        client = self.install(FakeClient([make_result()]))

        first = tools.search_web("ai")
        second = tools.search_web("ai")

        self.assertEqual(len(client.calls), 1)
        self.assertEqual(first, second)

    def test_cache_is_keyed_by_filters(self) -> None:
        client = self.install(FakeClient([make_result()]))

        tools.search_web("ai")
        tools.search_web("ai", freshness="last_month")

        self.assertEqual(len(client.calls), 2)

    def test_cache_expires(self) -> None:
        client = self.install(FakeClient([make_result()]))

        with mock.patch.object(tools.time, "monotonic", return_value=0):
            tools.search_web("ai")
        with mock.patch.object(
            tools.time, "monotonic", return_value=tools.CACHE_TTL_SECONDS + 1
        ):
            tools.search_web("ai")

        self.assertEqual(len(client.calls), 2)

    def test_missing_key_raises_a_configuration_error(self) -> None:
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("CONTEXT_DEV_API_KEY", None)
            with mock.patch.object(tools, "_client_state", None):
                with self.assertRaises(tools.WebSearchNotConfigured):
                    tools.search_web("ai")

    def test_rejected_key_is_reported_without_the_key(self) -> None:
        request = httpx.Request("POST", "https://api.context.dev/v1/web/search")
        error = AuthenticationError(
            "invalid key ctxt_secret_should_not_leak",
            response=httpx.Response(401, request=request),
            body=None,
        )
        self.install(FakeClient(error=error))

        with self.assertRaises(tools.WebSearchError) as caught:
            tools.search_web("ai")

        self.assertIn("CONTEXT_DEV_API_KEY", str(caught.exception))
        self.assertNotIn("ctxt_secret", str(caught.exception))

    def test_rate_limit_and_status_errors_are_translated(self) -> None:
        request = httpx.Request("POST", "https://api.context.dev/v1/web/search")
        cases = [
            (RateLimitError("slow down", response=httpx.Response(429, request=request), body=None), "rate limit"),
            (APIStatusError("boom", response=httpx.Response(500, request=request), body=None), "status 500"),
        ]

        for error, expected in cases:
            with self.subTest(expected=expected):
                tools.clear_cache()
                self.install(FakeClient(error=error))
                with self.assertRaises(tools.WebSearchError) as caught:
                    tools.search_web("ai")
                self.assertIn(expected, str(caught.exception))

    def test_rejects_invalid_arguments(self) -> None:
        cases = [
            ("", {}),
            ("x" * (tools.MAX_QUERY_CHARACTERS + 1), {}),
            ("ai", {"num_results": 0}),
            ("ai", {"num_results": tools.MAX_NUM_RESULTS + 1}),
            ("ai", {"freshness": "ever"}),
        ]

        for query, kwargs in cases:
            with self.subTest(query=query, kwargs=kwargs):
                with self.assertRaises(ValueError):
                    tools.search_web(query, **kwargs)

    def test_run_search_tool_returns_json_and_never_raises(self) -> None:
        self.install(FakeClient([make_result()]))
        payload = json.loads(tools.run_search_tool({"query": "ai"}))
        self.assertEqual(payload["results"][0]["url"], "https://example.com")

        with mock.patch.object(
            tools, "search_web", side_effect=tools.WebSearchError("down")
        ):
            self.assertEqual(
                json.loads(tools.run_search_tool({"query": "ai"})),
                {"error": "down"},
            )

    def test_tool_output_limits_results_and_truncates_markdown(self) -> None:
        results = [
            tools.WebResult(
                title=f"Title {index}",
                url=f"https://{index}.test",
                snippet="snippet",
                relevance="high",
                markdown="x" * (tools.TOOL_MAX_MARKDOWN_CHARACTERS + 100),
            )
            for index in range(7)
        ]

        payload = json.loads(tools.format_results_for_model(results))

        self.assertEqual(len(payload["results"]), tools.TOOL_MAX_RESULTS)
        self.assertTrue(payload["results"][0]["markdown"].endswith("[truncated]"))
        self.assertLessEqual(
            len(payload["results"][0]["markdown"]),
            tools.TOOL_MAX_MARKDOWN_CHARACTERS + len("\n[truncated]"),
        )

    def test_tool_output_omits_markdown_when_not_scraped(self) -> None:
        payload = json.loads(
            tools.format_results_for_model(
                [tools.WebResult("T", "https://t.test", "s", "low")]
            )
        )
        self.assertNotIn("markdown", payload["results"][0])


class ToolSchemaTests(unittest.TestCase):
    def test_schema_is_a_strict_function_with_a_required_query(self) -> None:
        function = tools.WEB_SEARCH_TOOL["function"]
        self.assertEqual(tools.WEB_SEARCH_TOOL["type"], "function")
        self.assertEqual(function["name"], "search_web")
        self.assertEqual(function["parameters"]["required"], ["query"])
        self.assertFalse(function["parameters"]["additionalProperties"])
        self.assertEqual(
            function["parameters"]["properties"]["freshness"]["enum"],
            list(tools.FRESHNESS_VALUES),
        )


if __name__ == "__main__":
    unittest.main()
