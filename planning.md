# RUA — Status & Roadmap

## Done

- Terminal CLI (`main.py`) streaming `[Thinking]` and `RUA:` replies.
- Local web UI (`UI/`): React + TypeScript + Vite + Tailwind + shadcn/ui.
- Flask HTTP/SSE bridge (`UI/server.py`) serving the chat, memory, and health APIs plus
  the built bundle on one port.
- Live Chain of Thought display, collapsed by default.
- Persistent memory behind one `MemoryBackend` surface, Postgres + pgvector (`memory/postgres_store.py`, `RUA_DATABASE_URL`):
  - 6-message episodic window.
  - top-3 semantic facts per turn.
  - background fact extraction on a worker thread.
  - schema created on first use; lazy connection pool.
- Memory Inspector drawer: stored facts, recall search, recent history, runtime status.
- Dark default / light theme toggle.
- Shared-token access gate (`RUA_ACCESS_TOKEN`), root-only unlock screen, fail-closed production mode.
- Guest access links (`memory/guest.py`): owner mints expiring tokens from the sidebar,
  each guest gets an isolated conversation and facts, revoked or expired links cascade
  their data away.
- Sidebar shell: collapsible navigation on desktop, modal overlay on mobile, with the
  emblem, memory, guest access, theme, ambience, thoughts, and log out controls.
- Render Free deployment (`render.yaml`, `wsgi.py`, gunicorn) with `/api/health` as the keep-alive probe.
- `unittest` suite for storage, auth, read models, store selection, the always-on contract, and the server route surface.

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
