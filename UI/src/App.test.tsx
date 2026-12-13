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
});
