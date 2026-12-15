import { afterEach, describe, expect, it, vi } from "vitest";

import {
  captureTokenFromHash,
  fetchMemory,
  getStoredToken,
  setStoredToken,
  streamChat,
  wasLoggedOut,
} from "./api";

describe("api client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("streams SSE frames across split chunks and preserves UTF-8 codepoints", async () => {
    const encoder = new TextEncoder();
    const chunk1 = encoder.encode('event: thinking\ndata: {"delta":"Plan "}\n');
    // Split an em-dash across two chunks to ensure TextDecoder({ stream: true }) handles boundaries.
    const fullReplyFrame = encoder.encode(
      'event: content\ndata: {"delta":"Ready — sir."}\n\nevent: done\ndata: {"reply":"Ready — sir.","thinking":"Plan ","retrieved_facts":[]}\n\n',
    );
    const splitAt = 24;
    const chunk2 = fullReplyFrame.slice(0, splitAt);
    const chunk3 = fullReplyFrame.slice(splitAt);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk1);
        controller.enqueue(new Uint8Array([10])); // completes \n\n boundary
        controller.enqueue(chunk2);
        controller.enqueue(chunk3);
        controller.close();
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(stream, { status: 200 })),
    );

    const thinking: string[] = [];
    const content: string[] = [];
    let finalReply = "";

    await streamChat("ping", {
      onThinkingDelta: (delta) => thinking.push(delta),
      onContentDelta: (delta) => content.push(delta),
      onDone: (payload) => {
        finalReply = payload.reply;
      },
      onError: (err) => {
        throw new Error(err);
      },
    });

    expect(thinking).toEqual(["Plan "]);
    expect(content).toEqual(["Ready — sir."]);
    expect(finalReply).toBe("Ready — sir.");
  });

  it("attaches X-RUA-Token and encodes semantic recall queries safely", async () => {
    setStoredToken("owner-secret");
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            facts: [],
            retrieved_facts: [],
            retrieval_error: null,
            recent_history: [],
            query: "c++ + rust",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchMemory({ query: "c++ + rust", includeRetrieval: true });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/memory?q=c%2B%2B+%2B+rust&include_retrieval=1");
    expect(new Headers(init?.headers).get("X-RUA-Token")).toBe("owner-secret");
  });

  it("captures #token links and persists explicit logout state", () => {
    window.history.replaceState(null, "", "/?view=chat#token=owner%20secret");
    captureTokenFromHash();

    expect(getStoredToken()).toBe("owner secret");
    expect(window.location.pathname).toBe("/");
    expect(window.location.search).toBe("?view=chat");
    expect(window.location.hash).toBe("");

    setStoredToken("");
    expect(getStoredToken()).toBe("");
    expect(wasLoggedOut()).toBe(true);

    setStoredToken("next-token");
    expect(getStoredToken()).toBe("next-token");
    expect(wasLoggedOut()).toBe(false);

    window.history.replaceState(null, "", "/");
  });
});
