# mcp-server

MCP (Model Context Protocol) server that exposes a set of tools — filesystem operations and a calculator — to any MCP-compatible client. Supports two transports: **stdio** (default, spawned as a child process) and **SSE** (HTTP, for remote connections).

---

## Prerequisites

- Node.js 20+
- npm 10+

---

## Installation

```bash
cd mcp-server
npm install
```

---

## Environment Variables

Copy `.env.example` to `.env` and fill in values.

| Variable | Description | Default |
|---|---|---|
| `MCP_TRANSPORT` | Transport to use: `stdio` or `sse` | `stdio` |
| `MCP_SERVER_PORT` | HTTP port when using SSE transport | `3001` |

---

## Running Locally

**Development (with auto-restart):**
```bash
npm run dev
```

**Production:**
```bash
npm start
```

> In **stdio** mode the process reads/writes MCP messages on stdin/stdout. You do not run it directly — the `server` service spawns it as a child process.

> In **SSE** mode the server starts an Express HTTP server on `MCP_SERVER_PORT`. The `server` service connects to `http://localhost:<MCP_SERVER_PORT>/sse`.

---

## Deployment

1. Set `MCP_TRANSPORT=sse` and choose a `MCP_SERVER_PORT`.
2. Deploy as a standard Node.js service (Docker, fly.io, Railway, etc.).
3. Ensure the `server` service can reach the SSE endpoint.

---

## How It Connects to Other Services

```
server  ──stdio──►  mcp-server   (MCP_TRANSPORT=stdio)
server  ──HTTP──►   mcp-server   (MCP_TRANSPORT=sse, via MCP_SERVER_URL)
```

The `server` service is the only consumer. The `frontend` has no direct connection to `mcp-server`.
