# MCP Demo

A three-service demonstration of the [Model Context Protocol](https://modelcontextprotocol.io). A Next.js chat UI talks to an Express backend that runs an agentic loop — calling Anthropic's Claude and delegating tool use to a dedicated MCP server.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         Browser                             │
└──────────────────────────┬──────────────────────────────────┘
                           │  HTTP POST /api/chat
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                       frontend                              │
│                  Next.js  :3000                             │
└──────────────────────────┬──────────────────────────────────┘
                           │  HTTP POST /api/chat
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                        server                               │
│              Express + MCP Client  :3002                    │
│           ┌─────────────────────────────┐                   │
│           │   Agentic loop              │                   │
│           │   1. Receive user message   │                   │
│           │   2. Call Anthropic API     │                   │
│           │   3. If tool_use → MCP      │                   │
│           │   4. Feed result back       │                   │
│           │   5. Repeat until done      │                   │
│           └─────────────────────────────┘                   │
└──────────┬────────────────────────┬────────────────────────┘
           │  stdio (default)       │  SSE (optional)
           ▼                        ▼
┌──────────────────────┐  ┌────────────────────────────────┐
│     mcp-server       │  │          mcp-server            │
│   child process      │  │      HTTP server  :3001        │
│   (same machine)     │  │   (any machine on network)     │
└──────────────────────┘  └────────────────────────────────┘
                                        │
                            ┌───────────┴──────────┐
                            │    Anthropic API      │
                            │  (claude-sonnet-4-6)  │
                            └──────────────────────┘
```

---

## Services

| Service | Port | Purpose |
|---|---|---|
| `frontend` | 3000 | Next.js chat UI |
| `server` | 3002 | Express API + MCP client + agentic loop |
| `mcp-server` | 3001 (SSE only) | MCP server with filesystem + calculator tools |

---

## Transport Modes

### stdio (default, recommended for local development)

`server` spawns `mcp-server` as a child process and communicates via stdin/stdout. No extra port needed. Both must run on the same machine.

```
server  ──[stdin/stdout]──►  mcp-server (child process)
```

Set in both services:
```
# server/.env
MCP_TRANSPORT=stdio

# mcp-server/.env
MCP_TRANSPORT=stdio
```

### SSE (Server-Sent Events, recommended for production / distributed)

`mcp-server` runs as an independent HTTP server. `server` connects to it over HTTP using Server-Sent Events for server→client messages and HTTP POST for client→server messages.

```
server  ──[HTTP SSE]──►  mcp-server :3001
```

Set in both services:
```
# server/.env
MCP_TRANSPORT=sse
MCP_SERVER_URL=http://localhost:3001/sse

# mcp-server/.env
MCP_TRANSPORT=sse
MCP_SERVER_PORT=3001
```

---

## Quick Start

### Prerequisites

- Node.js 20+
- npm 10+
- Anthropic API key — get one at https://console.anthropic.com

### One-time install

Run once from the repo root. Each service manages its own `node_modules`.

```bash
cd mcp-server && npm install && cd ..
cd server     && npm install && cd ..
cd frontend   && npm install && cd ..
```

---

### stdio mode (2 terminals — recommended for local dev)

In stdio mode the `server` spawns `mcp-server` automatically as a child process.
You do **not** run `mcp-server` manually.

**Terminal 1 — server** (starts the agentic backend and auto-spawns mcp-server):
```bash
cp server/.env.example server/.env
# Open server/.env and set ANTHROPIC_API_KEY=sk-ant-...
# Leave MCP_TRANSPORT=stdio (the default)

cd server && npm run dev
# Expected output:
#   MCP client connecting via stdio (spawning .../mcp-server/src/index.js)
#   MCP client connected. 10 tools available: add, subtract, ...
#   server running on port 3002
```

**Terminal 2 — frontend**:
```bash
cd frontend && npm run dev
# Expected output:
#   ▲ Next.js 15.x.x
#   - Local: http://localhost:3000
```

Open http://localhost:3000.

---

### SSE mode (3 terminals — for distributed / production-like setup)

In SSE mode `mcp-server` runs as an independent HTTP service.
Start services in this order: mcp-server → server → frontend.

**Terminal 1 — mcp-server**:
```bash
cp mcp-server/.env.example mcp-server/.env
# Open mcp-server/.env and set:
#   MCP_TRANSPORT=sse
#   MCP_SERVER_PORT=3001

cd mcp-server && npm run dev
# Expected output:
#   mcp-server running in SSE mode on port 3001
#   SSE endpoint : http://localhost:3001/sse
#   Health check : http://localhost:3001/health
#   API docs     : http://localhost:3001/api-docs/
```

**Terminal 2 — server**:
```bash
cp server/.env.example server/.env
# Open server/.env and set:
#   ANTHROPIC_API_KEY=sk-ant-...
#   MCP_TRANSPORT=sse
#   MCP_SERVER_URL=http://localhost:3001/sse

cd server && npm run dev
# Expected output:
#   MCP client connecting via SSE to http://localhost:3001/sse
#   MCP client connected. 10 tools available: add, subtract, ...
#   server running on port 3002
```

**Terminal 3 — frontend**:
```bash
cd frontend && npm run dev
# Open http://localhost:3000
```

---

### Available endpoints (once running)

| Endpoint | Description |
|---|---|
| http://localhost:3000 | Chat UI |
| http://localhost:3002/api-docs/ | server Swagger UI |
| http://localhost:3001/api-docs/ | mcp-server Swagger UI (SSE mode only) |
| http://localhost:3001/health | mcp-server health check (SSE mode only) |

---

### Known limitations

- **ANTHROPIC_API_KEY is required.** The server will start without it but every chat request will fail. Set it in `server/.env` before starting.
- **Conversation history is stored in `server/data/conversation.json`** — a plain JSON file on disk. It is not thread-safe under concurrent writes. Acceptable for single-user local use.
- **stdio mode requires both services on the same machine.** The server spawns `mcp-server` from the path `../mcp-server/src/index.js` relative to the server's working directory. This assumes the standard repo layout.
- **History loaded from prior sessions shows no tool-call details.** The raw Anthropic message format does not carry the `toolCallsMade` metadata that the live response does. Tool calls made in past turns are not shown in the expanded indicator on history reload.
