# RUA Web UI

Minimalist Black, White, Grey, Blue, and Orange interface for **RUA**, hosted inside `UI/`.

The UI talks to the Flask bridge in `UI/server.py`. RUA is always-on, so there is no
end-session control.

## Run on Port `8000`

1. Build the frontend bundle:
   ```powershell
   cd UI
   npm install
   npm run build
   ```
2. Start the server from the repo root:
   ```powershell
   .venv\Scripts\python.exe UI\server.py
   ```
3. Open `http://127.0.0.1:8000` (pass `--port <PORT>` or set `RUA_UI_PORT` to override).

## Development Mode (Hot Reload)

```powershell
# Terminal 1 (from repo root)
.venv\Scripts\python.exe UI\server.py

# Terminal 2 (inside UI/)
npm run dev
```
