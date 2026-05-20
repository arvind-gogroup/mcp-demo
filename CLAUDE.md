# MCP Demo — Claude Context

## Full System Architecture

Three independently deployable Node.js services. No shared code, no monorepo tooling, no root `package.json`.

```
browser
  │
  │  HTTP POST /api/chat  { message: "..." }
  ▼
frontend  (Next.js, port 3000)
  │
  │  HTTP POST /api/chat  { message: "..." }
  ▼
server  (Express, port 3002)
  │  reads/writes: data/conversation.json
  │
  ├──► Anthropic Messages API  (HTTPS, external)
  │
  └──► mcp-server  (MCP protocol — stdio OR SSE)
         ├── tool: filesystem operations
         └── tool: calculator
```

---

## How Services Communicate

### browser → frontend

The browser loads the Next.js app. The chat UI sends `POST /api/chat` with `{ message: string }` and receives `{ reply: string }`.

### frontend → server

`frontend` calls `server` directly from the browser using `fetch`. The URL comes from `NEXT_PUBLIC_API_URL`. No Next.js API routes are involved.

### server → Anthropic

`server` uses `@anthropic-ai/sdk` to call the Anthropic Messages API. The `ANTHROPIC_API_KEY` is held only in `server`'s environment — it never reaches the browser.

### server → mcp-server

`server` is an MCP client. `mcp-server` is an MCP server. They communicate using the Model Context Protocol. The physical transport is either:

- **stdio**: `server` spawns `mcp-server` as a child process and exchanges MCP messages over stdin/stdout.
- **SSE**: `mcp-server` runs as an HTTP server; `server` connects to its `/sse` endpoint.

---

## Transport Modes

### When to use stdio

- Local development (simplest setup — only one `npm run dev` needed for the backend).
- Single-machine deployments.
- When you do not need `mcp-server` to be independently scaled or restarted.

### When to use SSE

- Production / distributed deployments where services run on separate machines.
- When you want to restart `mcp-server` without restarting `server`.
- When multiple `server` instances need to share one `mcp-server`.

### Switching between modes

| File | Variable | stdio value | SSE value |
|---|---|---|---|
| `mcp-server/.env` | `MCP_TRANSPORT` | `stdio` | `sse` |
| `server/.env` | `MCP_TRANSPORT` | `stdio` | `sse` |
| `server/.env` | `MCP_SERVER_URL` | (unused) | `http://localhost:3001/sse` |

Both services must be set to the same transport.

---

## Repo Conventions

- **No root package.json.** Each service is installed and run independently.
- **No shared `node_modules`.** Each service manages its own dependencies.
- **Exact versions in package.json.** No `^` or `~` prefixes. Pin everything.
- **ES modules throughout.** All three services use `"type": "module"`.
- **`.env` files are local.** They are (or should be) gitignored. `.env.example` is the source of truth for required variables.
- **Each service has its own CLAUDE.md.** Prefer reading the service-level CLAUDE.md when working inside a service directory.

---

## Coding Standards

### Simplicity

- Use the simplest syntax that works.
- No clever abstractions or design patterns.
- If there are two ways to do something, pick the more readable one.

### Code Style

- Every function must have a JSDoc comment: what it does, params, and return value.
- Every file must have a top-level comment explaining what it is and its role in the system.
- Inline comments for anything non-obvious.
- Descriptive variable names. No single-letter variables except loop counters (`i`, `j`).

### Dependencies

- No dependency that can be replaced by 10 lines of code.
- Exact versions in `package.json` — no `^` or `~`.
- When adding a dependency, add it to the service that needs it only, not to all three.
