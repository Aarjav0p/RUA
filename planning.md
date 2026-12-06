# RUA — Status & Roadmap

## Done

- Terminal CLI (`main.py`) streaming `[Thinking]` and `RUA:` replies.
- Local web UI (`UI/`): React + TypeScript + Vite + Tailwind + shadcn/ui.
- Flask HTTP/SSE bridge (`UI/server.py`) serving the chat, memory, and health APIs plus
  the built bundle on one port.
- Live Chain of Thought display, collapsed by default.
- Persistent memory behind one `MemoryBackend` surface, SQLite (`memory/rua.db`) with `sqlite-vec` by default:
  - 6-message episodic window.
  - top-3 semantic facts per turn.
  - background fact extraction on a worker thread.
  - optional Postgres + pgvector store (`memory/postgres_store.py`) selected via `RUA_DATABASE_URL`, same schema and API.
- Memory Inspector drawer: stored facts, recall search, recent history, runtime status.
- Dark default / light theme toggle.
- `unittest` suite for memory, read models, store selection, the always-on contract, and the server route surface.

## Planned

### Tools

`plugins/tools.py` is the placeholder for function calling and local tool execution.
Not designed or wired yet.

### Voice

`voice/` is the placeholder for local speech:

- **STT:** `faster-whisper` (`whisper-large-v3-turbo`)
- **TTS:** `Kokoro-82M`

### Later

- Proactive behavior (reminders, follow-ups) once tools exist.
- Optional latency work: semantic retrieval currently embeds the prompt on the reply
  path, and the memory drawer re-embeds on open.
