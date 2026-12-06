# RUA

RUA is a local, always-on personal AI assistant with a composed, JARVIS-like presence.
It chats through a terminal CLI or a self-contained web UI, streams its reasoning while
it thinks, and remembers durable facts across sessions in a local SQLite database
(or a self-hosted Postgres + pgvector instance via `RUA_DATABASE_URL`).

It runs entirely on your machine. The only remote calls are to the NVIDIA NIM API for
chat and embeddings.

## How It Is Put Together

| Path | Responsibility |
|---|---|
| `core/llm.py` | NVIDIA NIM chat + embedding calls, streaming, thinking extraction, memory wiring |
| `memory/store.py`, `memory/postgres_store.py` | `MemoryBackend` implementations: SQLite + `sqlite-vec` (default) and Postgres + pgvector |
| `memory/context.py` | 6-message episodic window, top-3 semantic facts, background fact extraction |
| `main.py` | Terminal CLI with live `[Thinking]` and `RUA:` output |
| `UI/` | React + TypeScript + Vite + Tailwind + shadcn/ui front end |
| `UI/server.py` | Flask HTTP/SSE bridge and static host for `UI/dist/` |
| `tests/` | `unittest` suite for memory storage and the always-on contract |
| `PRODUCT.md`, `DESIGN.md`, `planning.md`, `docs/` | Product, design, roadmap, and plan context |

## Requirements

- Python 3.14 with the repo's `.venv`
- Node.js 20.19+ (Vite 7)
- An `NVIDIA_API_KEY` in a root `.env`

## Setup

```powershell
.venv\Scripts\python.exe -m pip install -r requirements.txt
cd UI
npm install
cd ..
```

Create `.env` at the repo root:

```text
NVIDIA_API_KEY=your-key-here
# optional, defaults to the main chat model
FACT_EXTRACTION_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
# optional, use Postgres + pgvector for memory instead of the local SQLite file
RUA_DATABASE_URL=postgresql://user:password@localhost:5432/rua
```

## Run

**Terminal CLI**

```powershell
.venv\Scripts\python.exe main.py
```

**Web UI (single port `8000`)**

```powershell
cd UI
npm run build
cd ..
.venv\Scripts\python.exe UI\server.py
```

Open `http://127.0.0.1:8000`. Override the port with `--port <PORT>` or `RUA_UI_PORT`.

**Web UI development (hot reload)**

```powershell
# Terminal 1, repo root
.venv\Scripts\python.exe UI\server.py

# Terminal 2, inside UI/
npm run dev
```

The Vite dev server runs on `http://127.0.0.1:5173` and proxies `/api` to `:8000`.

## Tests

```powershell
.venv\Scripts\python.exe -m unittest discover -s tests
```

## How Memory Works

- Every user message and assistant reply is stored in `memory/rua.db`; reasoning is
  stored for display only and is never re-injected into the prompt.
 - With `RUA_DATABASE_URL` set, the same messages and facts live in Postgres tables
   (`messages`, `memory_facts` with a `vector` column) instead; the schema is created on
   first use and both backends expose the identical read/write surface.
- After a user message, a background worker asks the model for durable personal facts and
  embeds them with `nvidia/nemotron-3.5-embed-1b` (`2048` dimensions).
- Before a reply, RUA loads the last 6 messages plus the 3 most similar stored facts and
  adds them to the system prompt as untrusted reference context.
- Memory failures are logged and the chat continues.

## Current Status

Working today: CLI streaming, SSE web UI, live thinking display, persistent episodic and
semantic memory, background fact extraction, markdown/code rendering, memory inspector,
dark/light themes, and the memory/always-on test suite.

Not built yet: tool/function calling (`plugins/`) and local voice input/output (`voice/`).
See `planning.md` for the short roadmap.
