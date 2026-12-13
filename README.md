# RUA

RUA is an always-on personal AI assistant with a composed, JARVIS-like presence. It
streams live reasoning through a terminal CLI and remembers durable facts across
sessions in Postgres with `pgvector`.

The only remote calls are to the NVIDIA NIM API for chat and embeddings and to the
configured Postgres database.

## How It Is Put Together

| Path | Responsibility |
|---|---|
| `core/llm.py` | NVIDIA NIM chat and embedding calls, streaming, thinking extraction, memory wiring |
| `memory/store.py` | Shared records and the `MemoryBackend` protocol |
| `memory/postgres_store.py` | Postgres and pgvector backend with a lazy connection pool |
| `memory/context.py` | Six-message episodic window, top-three semantic facts, background fact extraction |
| `main.py` | Terminal CLI with live `[Thinking]` and `RUA:` output |
| `UI/` | Frontend-only Aurora Intelligence dashboard with deterministic mock data |
| `plugins/tools.py` | Reserved home for future tool and function calling |
| `voice/` | Reserved home for future local speech input and output |
| `tests/` | `unittest` coverage for storage, memory context, fact extraction, store selection, and always-on behavior |

## Requirements

- Python 3.14 with the repository's `.venv`
- `NVIDIA_API_KEY`
- A Postgres database with the `vector` extension

## Setup

```powershell
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Copy `.env.example` to `.env` and fill it in:

```text
NVIDIA_API_KEY=your-key-here
RUA_DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
# optional
FACT_EXTRACTION_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b
RUA_TEST_DATABASE_URL=postgresql://...   # a separate disposable test database
```

Use the Supabase session pooler on port `5432`, not the transaction pooler on port
`6543`. The application creates its tables on first use.

## Run

```powershell
.venv\Scripts\python.exe main.py
```

The CLI remains active until the terminal closes. RUA never terminates its own session.

## Web Dashboard Prototype

The `UI/` directory contains a new responsive Aurora Intelligence dashboard built with
React, TypeScript, Tailwind CSS, and Motion. It establishes the visual system and
interaction model for Conversation, Memory, Analytics, and Settings.

```powershell
cd UI
npm install
npm run dev
```

The current frontend is intentionally frontend-only: it uses deterministic local mock data
and does not yet connect to the Python backend, authentication, NVIDIA NIM streaming, or
persistent storage. See `UI/README.md` and `design-system/rua/MASTER.md` for its architecture,
responsive behavior, and verification commands.

## Tests

```powershell
.venv\Scripts\python.exe -m unittest discover -s tests
```

Live Postgres tests run only when `RUA_TEST_DATABASE_URL` is set. Point it at a separate,
disposable database because the suite creates a three-dimensional test vector column.

## How Memory Works

- Every user message and assistant reply is stored in Postgres. Reasoning is stored for
  display only and is never re-injected into prompt history.
- Durable facts live in `memory_facts` with a `vector(2048)` embedding.
- A background worker extracts candidate facts after each user message.
- Before a reply, RUA loads the last six messages and the three most similar stored facts.
- Memory failures are logged and the conversation continues.

## Reserved Work

- `plugins/tools.py` is reserved for tool and function calling.
- `voice/` is reserved for local speech-to-text and text-to-speech work.
