import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mockDashboard } from "@/data/mockDashboard";

import { App } from "./App";

function createJsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createSseResponse(frames: string[]) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const frame of frames) {
        controller.enqueue(encoder.encode(frame));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("loads the backend dashboard snapshot and streams live chat turns", async () => {
    const user = userEvent.setup();
    let storedMessages = [...mockDashboard.messages];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/dashboard") {
        return createJsonResponse({
          ...mockDashboard,
          messages: storedMessages,
          settings: {
            postgresOnline: true,
            nvidiaConfigured: true,
            webSearchConfigured: true,
            authRequired: false,
            authenticated: true,
            alwaysOn: true,
          },
        });
      }
      if (url === "/api/chat/stream") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { message?: string };
        storedMessages = [
          ...storedMessages,
          {
            id: "u-live",
            role: "user",
            content: body.message ?? "",
            timestamp: "10:00",
          },
          {
            id: "a-live",
            role: "assistant",
            content: "All systems operational, sir.",
            reasoning: "Checking telemetry...",
            timestamp: "10:00",
          },
        ];
        return createSseResponse([
          'event: thinking\ndata: {"delta":"Checking telemetry..."}\n\n',
          'event: content\ndata: {"delta":"All systems operational, sir."}\n\n',
          'event: done\ndata: {"reply":"All systems operational, sir.","thinking":"Checking telemetry...","retrieved_facts":[]}\n\n',
        ]);
      }
      return createJsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(
      await screen.findByText(
        "Review my priorities for this week and tell me what deserves attention first.",
      ),
    ).toBeInTheDocument();

    const input = screen.getByRole("textbox", { name: "Message RUA" });
    await user.type(input, "Status report");
    await user.keyboard("{Enter}");

    expect(
      await screen.findByText("All systems operational, sir."),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/chat/stream",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  it("prompts for owner token when server returns 401 auth_required", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (headers.get("X-RUA-Token") === "secret-pass") {
        return createJsonResponse(mockDashboard, 200);
      }
      return createJsonResponse(
        { error: "Unauthorized", auth_required: true },
        401,
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    const tokenInput = await screen.findByLabelText("Access token");
    await user.type(tokenInput, "secret-pass");
    await user.click(screen.getByRole("button", { name: "Unlock RUA" }));

    expect(
      await screen.findByText(
        "Review my priorities for this week and tell me what deserves attention first.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps saved-token visits on the unlock screen until continued", async () => {
    const user = userEvent.setup();
    localStorage.setItem("rua-access-token", "secret-pass");
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        if (headers.get("X-RUA-Token") === "secret-pass") {
          return createJsonResponse(mockDashboard, 200);
        }
        return createJsonResponse(
          { error: "Unauthorized", auth_required: true },
          401,
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    const continueButton = screen.getByRole("button", {
      name: "Continue to RUA",
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(continueButton);

    expect(
      await screen.findByText(
        "Review my priorities for this week and tell me what deserves attention first.",
      ),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("rua-access-token")).toBe("secret-pass");
  });

  it("rejects an invalid token and keeps the unlock screen visible", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      createJsonResponse({ error: "Unauthorized", auth_required: true }, 401),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    const tokenInput = await screen.findByLabelText("Access token");
    await user.type(tokenInput, "wrong-token");
    await user.click(screen.getByRole("button", { name: "Unlock RUA" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That token was not accepted.",
    );
    expect(screen.getByLabelText("Access token")).toBeInTheDocument();
    expect(localStorage.getItem("rua-access-token")).toBeNull();
    expect(localStorage.getItem("rua-logged-out")).toBe("1");
  });

  it("logs out from the header, clears the token, and stays locked on return", async () => {
    const user = userEvent.setup();
    localStorage.setItem("rua-access-token", "secret-pass");
    const fetchMock = vi.fn(async () => createJsonResponse(mockDashboard, 200));
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = render(<App />);

    await user.click(
      screen.getByRole("button", { name: "Continue to RUA" }),
    );
    await screen.findByText(
      "Review my priorities for this week and tell me what deserves attention first.",
    );

    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(
      screen.getByRole("button", { name: "Unlock RUA" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("banner", { name: "RUA" })).not.toBeInTheDocument();
    expect(localStorage.getItem("rua-access-token")).toBeNull();
    expect(localStorage.getItem("rua-logged-out")).toBe("1");

    unmount();
    const fetchCallsBeforeRemount = fetchMock.mock.calls.length;
    render(<App />);

    expect(
      screen.getByRole("button", { name: "Unlock RUA" }),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.length).toBe(fetchCallsBeforeRemount);
  });

  it("shares browser geolocation on opt-in and attaches clientContext to chat streams", async () => {
    const user = userEvent.setup();
    let capturedBody: { message?: string; clientContext?: Record<string, unknown> } = {};
    let storedMessages = [...mockDashboard.messages];

    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: 26.9124,
          longitude: 75.7873,
          accuracy: 100,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      });
    });

    vi.stubGlobal("navigator", {
      ...navigator,
      language: "en-IN",
      geolocation: {
        getCurrentPosition,
        watchPosition: vi.fn(),
        clearWatch: vi.fn(),
      },
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/dashboard") {
        return createJsonResponse({
          ...mockDashboard,
          messages: storedMessages,
        }, 200);
      }
      if (url === "/api/chat/stream") {
        capturedBody = JSON.parse(String(init?.body ?? "{}")) as typeof capturedBody;
        storedMessages = [
          ...storedMessages,
          {
            id: "u-loc",
            role: "user",
            content: capturedBody.message ?? "",
            timestamp: "10:01",
          },
          {
            id: "a-loc",
            role: "assistant",
            content: "Jaipur time verified, sir.",
            timestamp: "10:01",
          },
        ];
        return createSseResponse([
          'event: content\ndata: {"delta":"Jaipur time verified, sir."}\n\n',
          'event: done\ndata: {"reply":"Jaipur time verified, sir.","thinking":null,"retrieved_facts":[]}\n\n',
        ]);
      }
      return createJsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    const shareButton = await screen.findByRole("button", {
      name: "Share browser location",
    });
    await user.click(shareButton);

    expect(
      await screen.findByRole("button", {
        name: "Disable shared browser location",
      }),
    ).toBeInTheDocument();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);

    const input = screen.getByRole("textbox", { name: "Message RUA" });
    await user.type(input, "Where am I?");
    await user.keyboard("{Enter}");

    expect(
      await screen.findByText("Jaipur time verified, sir."),
    ).toBeInTheDocument();
    expect(capturedBody.clientContext?.geolocation).toEqual({
      status: "granted",
      latitude: 26.9124,
      longitude: 75.7873,
      accuracyMeters: 100,
    });
    expect(typeof capturedBody.clientContext?.timezone).toBe("string");
  });
});
