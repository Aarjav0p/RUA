import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildChatClientContext,
  getBrowserTimezone,
  requestBrowserLocation,
} from "./location";

describe("location utilities", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("includes browser timezone and fallback geolocation status when unshared", () => {
    const context = buildChatClientContext({ status: "not_shared" });
    expect(context.timezone).toBe(getBrowserTimezone());
    expect(context.geolocation).toEqual({ status: "not_shared" });
  });

  it("includes coordinates when browser geolocation is granted", () => {
    const context = buildChatClientContext({
      status: "granted",
      latitude: 26.9124,
      longitude: 75.7873,
      accuracyMeters: 250,
    });
    expect(context.geolocation).toEqual({
      status: "granted",
      latitude: 26.9124,
      longitude: 75.7873,
      accuracyMeters: 250,
    });
  });

  it("maps browser geolocation success and permission denial cleanly", async () => {
    const getCurrentPosition = vi.fn(
      (success: PositionCallback) => {
        success({
          coords: {
            latitude: 26.9124,
            longitude: 75.7873,
            accuracy: 150,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
            toJSON: () => ({}),
          },
          timestamp: 1_765_816_000_000,
          toJSON: () => ({}),
        });
      },
    );
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition,
        watchPosition: vi.fn(),
        clearWatch: vi.fn(),
      },
    });

    const granted = await requestBrowserLocation();
    expect(granted.status).toBe("granted");
    expect(granted.latitude).toBeCloseTo(26.9124);
    expect(granted.longitude).toBeCloseTo(75.7873);

    getCurrentPosition.mockImplementationOnce(
      (_success: PositionCallback, error?: PositionErrorCallback | null) => {
        error?.({
          code: 1,
          message: "Denied",
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        });
      },
    );

    const denied = await requestBrowserLocation();
    expect(denied.status).toBe("denied");
    expect(denied.errorMessage).toContain("denied");
  });
});
