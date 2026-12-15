import json
import unittest
import urllib.error
from unittest import mock

import plugins.tools as tools


class ClientContextParsingTests(unittest.TestCase):
    def test_validates_timezone_and_coordinates(self) -> None:
        ctx = tools.ClientContext.from_payload(
            {
                "timezone": "Asia/Kolkata",
                "locale": "en-IN",
                "geolocation": {
                    "status": "granted",
                    "latitude": 26.9124,
                    "longitude": 75.7873,
                    "accuracyMeters": 180,
                },
            }
        )
        self.assertEqual(ctx.timezone, "Asia/Kolkata")
        self.assertEqual(ctx.locale, "en-IN")
        self.assertEqual(ctx.geolocation_status, "granted")
        self.assertAlmostEqual(ctx.latitude or 0.0, 26.9124)
        self.assertAlmostEqual(ctx.longitude or 0.0, 75.7873)
        self.assertEqual(ctx.accuracy_meters, 180.0)

    def test_drops_invalid_timezone_and_out_of_range_coords(self) -> None:
        ctx = tools.ClientContext.from_payload(
            {
                "timezone": "Mars/Olympus",
                "geolocation": {
                    "status": "denied",
                    "latitude": 120.0,
                    "longitude": -200.0,
                    "accuracyMeters": -5,
                },
            }
        )
        self.assertIsNone(ctx.timezone)
        self.assertEqual(ctx.geolocation_status, "denied")
        self.assertIsNone(ctx.latitude)
        self.assertIsNone(ctx.longitude)
        self.assertIsNone(ctx.accuracy_meters)


class TimeToolTests(unittest.TestCase):
    def test_uses_requested_iana_timezone_over_client_context(self) -> None:
        ctx = tools.ClientContext(timezone="America/New_York")
        result = tools.get_current_time("Asia/Kolkata", client_context=ctx)
        self.assertEqual(result["timezone"], "Asia/Kolkata")
        self.assertEqual(result["utc_offset"], "+05:30")
        self.assertEqual(result["source"], "requested_timezone")

    def test_uses_client_timezone_when_omitted(self) -> None:
        ctx = tools.ClientContext(timezone="Asia/Kolkata")
        result = tools.get_current_time(client_context=ctx)
        self.assertEqual(result["timezone"], "Asia/Kolkata")
        self.assertEqual(result["source"], "client_timezone")

    def test_rejects_unknown_iana_timezone(self) -> None:
        payload = json.loads(tools.run_time_tool({"timezone": "Invalid/Zone"}))
        self.assertIn("Unknown IANA timezone", payload["error"])

    def test_cli_context_uses_local_clock(self) -> None:
        result = tools.get_current_time(
            client_context=tools.ClientContext(source="cli")
        )
        self.assertEqual(result["source"], "local_cli_clock")

    def test_missing_context_falls_back_to_utc(self) -> None:
        result = tools.get_current_time(client_context=tools.ClientContext())
        self.assertEqual(result["timezone"], "UTC")
        self.assertEqual(result["source"], "server_utc_fallback")


class LocationToolTests(unittest.TestCase):
    def setUp(self) -> None:
        tools.clear_cache()
        self.addCleanup(tools.clear_cache)

    def test_reverse_geocodes_shared_browser_coordinates_and_caches(self) -> None:
        ctx = tools.ClientContext(
            timezone="Asia/Kolkata",
            locale="en-IN",
            geolocation_status="granted",
            latitude=26.9124,
            longitude=75.7873,
            accuracy_meters=420,
        )
        sample_geo = {
            "address": {
                "city": "Jaipur",
                "state": "Rajasthan",
                "country": "India",
                "country_code": "IN",
            },
            "display_name": "Jaipur, Rajasthan, India",
        }

        with mock.patch.object(
            tools, "_fetch_reverse_geocode_json", return_value=sample_geo
        ) as fetch_geo:
            first = json.loads(tools.run_location_tool({}, client_context=ctx))
            second = json.loads(tools.run_location_tool({}, client_context=ctx))

        fetch_geo.assert_called_once()
        self.assertTrue(first["location_available"])
        self.assertEqual(first["source"], "browser_geolocation")
        self.assertEqual(first["city"], "Jaipur")
        self.assertEqual(first["state"], "Rajasthan")
        self.assertEqual(first["country"], "India")
        self.assertEqual(first["country_code"], "in")
        self.assertEqual(first["timezone"], "Asia/Kolkata")
        self.assertEqual(first["accuracy_meters"], 420)
        self.assertEqual(first["city"], second["city"])

    def test_returns_coordinates_and_error_note_when_reverse_geocode_fails(self) -> None:
        ctx = tools.ClientContext(
            timezone="Asia/Kolkata",
            geolocation_status="granted",
            latitude=26.9124,
            longitude=75.7873,
        )
        with mock.patch.object(
            tools,
            "_fetch_reverse_geocode_json",
            side_effect=urllib.error.URLError("offline"),
        ):
            payload = json.loads(tools.run_location_tool({}, client_context=ctx))

        self.assertTrue(payload["location_available"])
        self.assertEqual(payload["timezone"], "Asia/Kolkata")
        self.assertIn("Reverse geocoding failed", payload["geocode_error"])

    def test_denied_and_unshared_fall_back_to_browser_timezone(self) -> None:
        denied = tools.get_current_location(
            client_context=tools.ClientContext(
                timezone="Asia/Kolkata",
                geolocation_status="denied",
            )
        )
        self.assertFalse(denied["location_available"])
        self.assertEqual(denied["source"], "timezone_fallback")
        self.assertEqual(denied["permission_state"], "denied")
        self.assertEqual(denied["timezone"], "Asia/Kolkata")

        unshared = tools.get_current_location(
            client_context=tools.ClientContext(
                timezone="Asia/Kolkata",
                geolocation_status="not_shared",
            )
        )
        self.assertFalse(unshared["location_available"])
        self.assertEqual(unshared["permission_state"], "not_shared")
        self.assertIn("not shared", unshared["note"])

    def test_cli_reports_location_unavailable_without_browser(self) -> None:
        cli_loc = tools.get_current_location(
            client_context=tools.ClientContext(source="cli")
        )
        self.assertFalse(cli_loc["location_available"])
        self.assertEqual(cli_loc["source"], "cli")

    def test_tool_schemas_are_registered(self) -> None:
        names = [tool["function"]["name"] for tool in tools.ALL_TOOLS]
        self.assertEqual(
            names, ["search_web", "get_current_time", "get_current_location"]
        )


if __name__ == "__main__":
    unittest.main()
