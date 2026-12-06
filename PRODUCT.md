# Product

<!-- impeccable:product-schema 1 -->

## Platform

Local web + terminal CLI.

## Stack

React + TypeScript + Vite with Tailwind CSS and shadcn/ui (Radix UI primitives) inside `UI/`, paired with a Python Flask server (`UI/server.py`) serving APIs, SSE streams, and `UI/dist/` on `127.0.0.1:8000`. The shared Python core uses the NVIDIA NIM API through the `openai` client and stores memory in SQLite with `sqlite-vec` by default, or in Postgres + pgvector when `RUA_DATABASE_URL` is set.

## Users

Single personal owner ("sir") on a local desktop, with occasional mobile browser access (`375px+`). One continuous conversation and memory history is shared between the CLI and the web UI through the memory store (`memory/rua.db` by default, or the Postgres backend when `RUA_DATABASE_URL` is set).

## Product Purpose

An always-on local personal aide: chat in real time from the terminal or browser, watch its Chain of Thought on demand, keep durable personal facts across sessions, and inspect what it remembers. The process runs until the owner closes the terminal; RUA never ends its own session.

## Positioning

A private, persistent personal aide backed by local episodic and semantic vector memory (SQLite + `sqlite-vec`, or Postgres + pgvector) and live reasoning streams (`core/llm.py`), avoiding generic multi-tenant chatbot chrome.

## Operating Context

- Local single-port execution (`http://127.0.0.1:8000`) bridging browser requests directly to `core.llm` (`stream_llm`, `conversation_memory`, `memory_store`).
- The CLI (`main.py`) and the web UI share the same memory and persona.
- Desktop-first workspace layout with a mobile-friendly slide-over Memory Inspector drawer and virtual-keyboard-safe `100dvh` framing.
- One turn at a time; the server serializes chat requests with a lock.

## Capabilities and Constraints

- **Included scope:** Real-time SSE chat streaming, GFM Markdown + syntax-highlighted code blocks with copy actions, collapsed-by-default borderless grey Chain of Thought disclosure, collapsible Memory Inspector drawer (facts, semantic recall search, 6-message episodic window, runtime status), dark default / light toggle, and terminal CLI streaming.
- **Deferred roadmap (not wired):** tool/function calling (`plugins/tools.py`) and local voice STT/TTS (`voice/`: `faster-whisper` `whisper-large-v3-turbo`, `Kokoro-82M`). See `planning.md`.
- **Repository boundary:** All Web UI source, build artifacts, dependencies, and HTTP/SSE server code live strictly inside `UI/`. The shared core and memory modules stay importable by both the CLI and the server.

## Brand Commitments

- **Identity & Voice:** RUA ("Personal Aide") maintains a composed, concise, subtly witty JARVIS-inspired presence, addressing the user as "sir" in both assistant responses and understated UI microcopy (greetings, status labels).
- **Visual Spec Anchor:** Follows the confirmed black, white, grey, blue, and orange minimalist specification in `DESIGN.md` / `.impeccable/design-full.md`.

## Evidence on Hand

- Working Python core and persistent SQLite store: `core/llm.py` (`nvidia/nemotron-3.5-super-vl-120b-a12b`, `nvidia/nemotron-3.5-embed-1b`), `memory/store.py`, `memory/context.py`, `memory/rua.db`, `main.py`, and `tests/`.
- Confirmed design and requirements specification: `DESIGN.md` and `.impeccable/design-full.md`.

## Product Principles

1. **Quiet Utility:** Keep the conversation front and center; secondary controls and memory tools stay tucked behind deliberate disclosure.
2. **Honest State:** Reflect streaming, reasoning, server reachability, and semantic retrieval failures clearly without blocking the user.
3. **Always Available:** RUA stays online until the owner stops the process; it has no self-termination or session-ending behavior.
4. **Composable Restraint:** Match standard desktop and mobile affordances smoothly with compositor-friendly motion and strict reduced-motion respect.

## Accessibility & Inclusion

- Meet WCAG AA (`>= 4.5:1`) contrast across both dark and light themes, keep keyboard focus indicators crisp, support IME-safe `Enter` submission, and honor `prefers-reduced-motion`.
