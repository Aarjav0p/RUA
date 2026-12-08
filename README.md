# RUA

RUA is an always-on personal AI assistant with a composed, JARVIS-like presence. It chats
through a terminal CLI or a self-contained web UI, streams its reasoning while it thinks,
and remembers durable facts across sessions in Postgres with `pgvector`.

It can run locally or on Render's free tier. The only remote calls are to the NVIDIA NIM
API for chat and embeddings, and to the configured Postgres database.

## How It Is Put Together

| Path | Responsibility |
|---|---|
| `core/llm.py` | NVIDIA NIM chat + embedding calls, streaming, thinking extraction, memory wiring |
| `memory/store.py` | Shared records and the `MemoryBackend` protocol |
| `memory/postgres_store.py` | Postgres + pgvector backend with a lazy connection pool |
| `memory/context.py` | 6-message episodic window, top-3 semantic facts, background fact extraction |
| `main.py` | Terminal CLI with live `[Thinking]` and `RUA:` output |
| `UI/` | React + TypeScript + Vite + Tailwind + shadcn/ui front end |
| `UI/server.py` | Flask HTTP/SSE bridge, access-token gate, and static host for `UI/dist/` |
| `wsgi.py`, `render.yaml` | Production entrypoint and Render blueprint |
| `tests/` | `unittest` suite for storage, auth, read models, and the always-on contract |

## Requirements

- Python 3.14 with the repo's `.venv`
- Node.js 20.19+ (Vite 7)
- `NVIDIA_API_KEY`
- A Postgres database with the `vector` extension (Supabase Free works)

## Setup

```powershell
.venv\Scripts\python.exe -m pip install -r requirements.txt
cd UI
npm install
cd ..
```

Copy `.env.example` to `.env` and fill it in:

```text
NVIDIA_API_KEY=your-key-here
RUA_DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
RUA_ACCESS_TOKEN=a-long-random-token
# optional
FACT_EXTRACTION_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
RUA_TEST_DATABASE_URL=postgresql://...   # a separate disposable test database
```

Use Supabase's **session pooler** string (`:5432`), not the direct host or transaction
pooler. The app creates its tables on first use; no manual SQL is needed.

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
# Terminal 1, repo root — untracked convenience wrapper with the reloader
.venv\Scripts\python.exe dev_server.py

# Terminal 2, inside UI/
npm run dev
```

The Vite dev server runs on `http://127.0.0.1:5173` and proxies `/api` to `:8000`.
`dev_server.py` is git-ignored; `UI/server.py` works the same way without the reloader.

## Access Token and Guest Links

When `RUA_ACCESS_TOKEN` is set, every API route except `/api/health` requires the token.
Open the UI once with `http://127.0.0.1:8000/#token=<token>`; the client stores it in
`localStorage`, removes it from the URL, and sends it as `X-RUA-Token`. A wrong token
shows an unlock screen. With `RUA_ENV=production`, a missing token makes the API return
`503` instead of running open.

The owner can also mint temporary guest links from the sidebar's **Guest access** panel.
Each link carries its own expiry (30 minutes to 24 hours) and opens RUA in a separate,
isolated conversation:

- Guests get their own episodic window and their own extracted facts, deleted when the
  link expires or is revoked. Your own memory is never shown to a guest.
- Guests cannot read the Memory Inspector, clear memory, or mint or list links.
- The raw guest link is listed in the panel every time, so you can re-copy it later from
  any device, and **Revoke** kills it immediately.

Send the copied link to a friend. When it expires, they get the unlock screen with
"This guest link has expired."

## Deploy on Render Free

1. Create a Supabase project, enable the `vector` extension, and copy the session-pooler
   URI.
2. In Render, create a Blueprint from this repo (`render.yaml`) or a Python web service
   with the build and start commands from that file.
3. Set `NVIDIA_API_KEY`, `RUA_DATABASE_URL`, and `RUA_ACCESS_TOKEN` in the dashboard.
4. Open `https://<service>.onrender.com/#token=<token>` once.

Render Free sleeps after 15 minutes; the first request wakes it in about a minute.
Point an external uptime checker at `/api/health` every day or two. Each ping runs a
`counts()` query, which also keeps Supabase from pausing after a week of inactivity.

## Tests

```powershell
.venv\Scripts\python.exe -m unittest discover -s tests
```

Storage tests run against `RUA_TEST_DATABASE_URL` and skip when it is unset. Point it at
a disposable database: the suite creates `memory_facts` with `vector(3)`.

## How Memory Works

- Every user message and assistant reply is stored in Postgres (`messages`); reasoning
  is stored for display only and is never re-injected into the prompt.
- Facts live in `memory_facts` with a `vector(2048)` embedding. The schema is created on
  first use.
- After a user message, a background worker asks the model for durable personal facts and
  embeds them with `nvidia/nemotron-3.5-embed-1b`.
- Before a reply, RUA loads the last 6 messages plus the 3 most similar stored facts and
  adds them to the system prompt as untrusted reference context.
- Memory failures are logged and the chat continues.

## Current Status

Working today: CLI streaming, SSE web UI, live thinking display, persistent episodic and
semantic memory, background fact extraction, markdown/code rendering, memory inspector,
dark/light themes, token-gated deployment, and the always-on test suite.

Not built yet: tool/function calling (`plugins/`) and local voice input/output (`voice/`).
See `planning.md` for the short roadmap.
