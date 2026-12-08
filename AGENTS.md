# AGENTS.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.


---
name: using-superpowers
description: Use when starting any conversation - establishes how to find and use skills, requiring skill invocation before ANY response including clarifying questions
---

<SUBAGENT-STOP>
If you were dispatched as a subagent to execute a specific task, ignore this skill.
</SUBAGENT-STOP>

<EXTREMELY-IMPORTANT>
If you think there is even a 1% chance a skill might apply to what you are doing, you ABSOLUTELY MUST invoke the skill.

IF A SKILL APPLIES TO YOUR TASK, YOU DO NOT HAVE A CHOICE. YOU MUST USE IT.

This is not negotiable. You cannot rationalize your way out of this.
</EXTREMELY-IMPORTANT>

## The Rule

**Invoke relevant or requested skills BEFORE any response or action** — including clarifying questions, exploring the codebase, or checking files. If it turns out wrong for the situation, you don't have to use it.

**Before entering plan mode:** if you haven't already brainstormed, invoke the brainstorming skill first.

Then announce "Using [skill] to [purpose]" and follow the skill exactly. If it has a checklist, create a todo per item.

## Skill Priority

When multiple skills apply, process skills come first — they set the approach, then implementation skills (frontend-design, etc.) carry it out. Brainstorming and systematic-debugging are Superpowers' most common process skills, but the rule holds for any of them.

- "Let's build X" → superpowers:brainstorming first, then implementation skills.
- "Fix this bug" → superpowers:systematic-debugging first, then domain skills.

## Red Flags

These thoughts mean STOP—you're rationalizing:

| Thought | Reality |
|---------|---------|
| "This is just a simple question" | Questions are tasks. Check for skills. |
| "I need more context first" | Skill check comes BEFORE clarifying questions. |
| "Let me explore the codebase first" | Skills tell you HOW to explore. Check first. |
| "I can check git/files quickly" | Files lack conversation context. Check for skills. |
| "Let me gather information first" | Skills tell you HOW to gather information. |
| "This doesn't need a formal skill" | If a skill exists, use it. |
| "I remember this skill" | Skills evolve. Read current version. |
| "This doesn't count as a task" | Action = task. Check for skills. |
| "The skill is overkill" | Simple things become complex. Use it. |
| "I'll just do this one thing first" | Check BEFORE doing anything. |
| "This feels productive" | Undisciplined action wastes time. Skills prevent this. |
| "I know what that means" | Knowing the concept ≠ using the skill. Invoke it. |

## Platform Adaptation

If your harness appears here, read its reference file for special instructions:

- Claude Code: `references/claude-code-tools.md`
- Codex: `references/codex-tools.md`
- Pi: `references/pi-tools.md`
- Antigravity: `references/antigravity-tools.md`
- Hermes Agent: `references/hermes-tools.md`
- Muse: `references/muse-tools.md`

## User Instructions

User instructions (CLAUDE.md, AGENTS.md, GEMINI.md, etc, direct requests) take precedence over skills, which in turn override default behavior. Only skip skill workflows or instructions when your human partner has explicitly told you to.

---

# Project Guide: RUA

RUA is a personal AI assistant with a JARVIS-like persona ("sir"), persistent Postgres + pgvector memory, live Chain of Thought streaming, a Python CLI, and a self-contained web UI. It runs locally or on Render Free.

## Where Things Are

- `core/llm.py` — NVIDIA NIM (`OpenAI` client) integration (`DEFAULT_MODEL`, `EMBEDDING_MODEL`, `2048`-dim embeddings), `stream_llm()`, and memory wiring. Reads `NVIDIA_API_KEY` (and optional `FACT_EXTRACTION_MODEL`) from `.env`.
- `memory/store.py`, `memory/context.py`, `memory/postgres_store.py`, `memory/guest.py` — `store.py` holds the shared records and `MemoryBackend` protocol; `PostgresMemoryStore` is the only backend (Postgres + pgvector). `core.llm._build_memory_store()` requires `RUA_DATABASE_URL` and raises without it. `ConversationMemory` runs the 6-message episodic window, top-3 semantic vector facts, and background `ThreadPoolExecutor` fact extraction. `memory/guest.py` owns the guest tables (`access_tokens`, `guest_messages`, `guest_facts`), token minting, and the token-scoped `GuestMemoryStore`.
- `main.py` — Terminal CLI loop streaming `[Thinking]` and `RUA:` replies.
- `UI/` — Self-contained React + TypeScript + Vite + Tailwind CSS v4 + shadcn/ui frontend (`UI/src/`) and Flask HTTP/SSE bridge (`UI/server.py` serving `UI/dist/` on `127.0.0.1:8000`).
- `tests/test_postgres_store.py` plus the auth, contract, server-surface, read-model, store-selection, and fact-extraction suites — `unittest` coverage for history, vector search, deduplication, `thinking` storage, the backend read models (`list_messages`, `list_facts`, `latest_user_message`, `counts`), the token gate, and store selection.
- `PRODUCT.md`, `DESIGN.md`, `.impeccable/` — Product context, compacted design map, and full UI specification (`.impeccable/design-full.md`).
- `plugins/tools.py`, `voice/`, `planning.md` — Planned tools and local STT/TTS notes (`faster-whisper`, `Kokoro-82M`); not wired yet.

## Build, Run & Test

- **Python environment**: Always use `.venv\Scripts\python.exe` (has `openai`, `python-dotenv`, `flask`, `psycopg`, `psycopg-pool`, `gunicorn`).
- **Run CLI**: `.venv\Scripts\python.exe main.py`
- **Build Web UI**: `cd UI; npm install; npm run build` (`tsc -b && vite build` into `UI/dist/`)
- **Run Web UI (single port `8000`)**: `.venv\Scripts\python.exe UI\server.py` (override port via `--port` or `RUA_UI_PORT`)
- **Dev mode (hot reload)**: run `.venv\Scripts\python.exe dev_server.py` (or `UI\server.py`) in one terminal and `cd UI; npm run dev` (`http://127.0.0.1:5173`, proxies `/api` to `:8000`) in another. `dev_server.py` is git-ignored.
- **Run Python tests**: `.venv\Scripts\python.exe -m unittest discover -s tests`
- **UI quality scan**: `~\.agents\skills\impeccable\scripts\impeccable.cmd detect --json UI/index.html UI/src` (or against a running URL).

## Conventions & Pitfalls to Avoid

- **Keep all Web UI files inside `UI/`**: Do not scatter frontend config, `node_modules/`, or web server files into the repo root, and leave `core/`, `memory/`, `main.py`, and root `requirements.txt` untouched for UI-only changes.
- **Ignore `test.py`**: Its module docstring marks it as an owner-only scratchpad.
- **Read memory through the backend, not raw SQL**: `UI/server.py` and any reader must call the `MemoryBackend` methods (`list_messages`, `list_facts`, `latest_user_message`, `counts`, `recent_messages`, `search_facts`, `add_message`, `add_fact`) and never open `store._session()` or write SQL outside `memory/`. `/api/health` degrades to `status: "offline"` (HTTP 200) when the store is unreachable.
- **Access token**: `RUA_ACCESS_TOKEN` gates every `/api/*` route except `/api/health`; the header is `X-RUA-Token` and query-string tokens are rejected. With `RUA_ENV=production`, a missing token returns `503` instead of running open. The UI takes the token from a `#token=…` fragment, stores it in `localStorage`, and strips it from the URL.
- **Guest tokens**: `core/llm.py` builds a process-level `guest_access_store` and `build_guest_memory(token_id)`. `UI/server.py` resolves a `Principal` (`owner` or `guest`) from the `X-RUA-Token` header. Guests are limited to `GET /api/session`, `GET /api/messages`, and `POST /api/chat/stream`; every other API route returns `403`. `GET /api/tokens`, `POST /api/tokens`, and `DELETE /api/tokens/<id>` are owner-only. The raw guest token is stored in plain text so the owner can re-read live links; authentication still looks up by `sha256` hash.
- **Guest data is separate**: a guest turn reads and writes only `guest_messages` and `guest_facts` for that token. Never point a guest path at the owner's `messages` or `memory_facts` tables, and never let a guest write `_server_state["last_prompt"]`.
- **Health is the keep-alive**: `/api/health` runs a `counts()` query on every request, even without a token, so an external uptime ping keeps Supabase out of its 7-day idle pause. Counts are omitted from the response without a valid token.
- **Deploy**: `render.yaml` + `wsgi.py` run gunicorn on Render Free (1 worker, 8 gthreads, 300 s timeout); the build installs Python deps and builds `UI/dist`. `RUA_ENV=production` is set there.
- **Postgres live tests**: `tests/test_postgres_store.py` skips unless `RUA_TEST_DATABASE_URL` is set, then loads it from `.env` on its own. Point it at a **separate, disposable** pgvector database (e.g. a `rua_test` database, not the one `RUA_DATABASE_URL` names): the suite builds `memory_facts` at `vector(3)`, and since the store only does `create table if not exists`, sharing a database with RUA leaves a `vector(3)` column that makes RUA's 2048-dim `add_fact` fail with `expected 3 dimensions, not 2048`.
- **Always-on**: RUA must never terminate the CLI or server. There is no session-ending token, process exit, or process-exit endpoint; the process runs until the terminal closes. `offline` in the UI means the server is unreachable, not that a session ended.
- **Do not re-inject `thinking` into prompt history**: Store `thinking` in `messages.thinking` for display only; `recent_messages()` intentionally omits it.
- **`requirements.txt`**: Root `requirements.txt` matches the imports (`openai`, `python-dotenv`, `flask`, `psycopg[binary,pool]`, `gunicorn`); reinstall into `.venv` after changing it. There is no SQLite dependency.
- **Postgres connection reuse**: `PostgresMemoryStore` keeps a `psycopg_pool.ConnectionPool` (min 1, max 3, `autocommit=True`) created lazily and closed via `atexit`, because a fresh connection per query costs a full TLS handshake and remote latency makes that the dominant cost. Use the **Supabase session pooler** (`:5432`), not transaction mode (`:6543`), which rejects psycopg's prepared statements.
