# server — Claude Context

## Purpose and Role

`server` is the brain of the system. It:

1. Receives a user message from `frontend` via `POST /api/chat`.
2. Loads conversation history from disk.
3. Runs an agentic loop: calls Anthropic Claude, handles `tool_use` blocks by forwarding them to `mcp-server` via MCP, feeds results back, repeats until Claude returns `end_turn`.
4. Appends the final assistant message to history and saves it to disk.
5. Returns Claude's reply and a log of all tool calls made.

Swagger UI is available at `/api-docs`.

---

## File Structure

```
server/
├── agent/
│   └── loop.js               # Agentic loop — Anthropic ↔ MCP tool calls
├── conversation/
│   └── store.js              # Read/write conversation history to JSON file
├── data/
│   └── .gitkeep              # Ensures data/ directory exists in git
├── mcp/
│   └── client.js             # MCP client — connects to mcp-server (stdio or SSE)
├── routes/
│   ├── chat.js               # POST /api/chat
│   └── history.js            # GET/DELETE /api/history/:sessionId
├── app.js                    # Express app — middleware, routes, Swagger
├── index.js                  # Entry point — connects MCP, starts HTTP server
├── package.json
├── .env
├── .env.example
├── README.md
└── CLAUDE.md
```

---

## Key Architectural Decisions

**MCP client is a module-level singleton, connected once at startup.** `mcp/client.js` creates one `Client` instance and one transport. All requests share it. The tool list is fetched and cached at connect time — no round-trip on each request.

**Agentic loop has no HTTP knowledge.** `agent/loop.js` takes `(sessionId, userMessage)` and returns `{ response, toolCallsMade }`. It imports from `conversation/store.js` and `mcp/client.js` directly. This keeps it independently testable.

**History is append-only JSON, read/written per request.** `conversation/store.js` reads the full file, updates the sessionId key, and writes it back. Simple and observable — the file is human-readable at any time. For high concurrency you'd use a database, but for a demo this is intentional.

**Routes are thin.** `routes/chat.js` validates input, calls `runAgentLoop`, and sends the result. No business logic lives in route handlers.

**Swagger scans route files.** `app.js` passes `["./routes/chat.js", "./routes/history.js"]` to swagger-jsdoc. `@openapi` JSDoc annotations live next to the route handlers that implement them.

**Transport is an environment concern.** `mcp/client.js` reads `MCP_TRANSPORT` once at startup and branches to either `StdioClientTransport` (spawns child process) or `SSEClientTransport` (HTTP). The rest of the codebase calls the same `callTool()` function regardless.

**`index.js` awaits `connectMCPClient()` before `app.listen()`.** If the MCP connection fails, the process exits with an error rather than serving requests that would fail at the tool-call stage.

---

## Coding Conventions

- ES modules (`"type": "module"` in package.json). Use `import`/`export`, not `require`.
- Every function must have a JSDoc comment: what it does, its params, and its return value.
- Every file must have a top-level comment explaining what it is and its role.
- Inline comments for anything non-obvious (e.g. why the loop uses `while (true)`).
- Descriptive variable names. No single-letter variables except loop counters.
- Express route handlers are thin — validate input, call a lib function, send response. No business logic directly in handlers.

---

## Environment Variables

| Variable | What it controls |
|---|---|
| `PORT` | Port Express listens on |
| `ANTHROPIC_API_KEY` | Authenticates calls to the Anthropic Messages API |
| `MCP_TRANSPORT` | How to connect to mcp-server: `stdio` (spawn child) or `sse` (HTTP) |
| `MCP_SERVER_URL` | SSE endpoint URL of mcp-server — only read when `MCP_TRANSPORT=sse` |
| `CONVERSATION_FILE_PATH` | Where conversation history JSON is read from and written to |
