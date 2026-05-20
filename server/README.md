# server

Express HTTP server that acts as an MCP client, runs an agentic loop against the Anthropic Messages API, and exposes a single `/api/chat` endpoint for the frontend. Conversation history is persisted to a local JSON file between requests.

Swagger UI is available at `/api-docs`.

---

## Prerequisites

- Node.js 20+
- npm 10+
- An Anthropic API key (https://console.anthropic.com)
- `mcp-server` running (stdio or SSE — see transport modes below)

---

## Installation

```bash
cd server
npm install
```

---

## Environment Variables

Copy `.env.example` to `.env` and fill in values.

| Variable | Description | Default |
|---|---|---|
| `PORT` | Port this Express server listens on | `3002` |
| `ANTHROPIC_API_KEY` | Anthropic API key — required | — |
| `MCP_TRANSPORT` | How to connect to mcp-server: `stdio` or `sse` | `stdio` |
| `MCP_SERVER_URL` | SSE endpoint of mcp-server (SSE mode only) | `http://localhost:3001/sse` |
| `CONVERSATION_FILE_PATH` | Path to the JSON file for conversation history | `./data/conversation.json` |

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

The Swagger UI will be available at `http://localhost:3002/api-docs`.

---

## Deployment

1. Set all environment variables, especially `ANTHROPIC_API_KEY`.
2. Set `MCP_TRANSPORT=sse` and point `MCP_SERVER_URL` at the deployed `mcp-server`.
3. Deploy as a standard Node.js service.
4. Ensure `CORS` is configured to allow requests from the deployed `frontend` origin.

---

## How It Connects to Other Services

```
frontend  ──HTTP POST /api/chat──►  server  ──MCP (stdio or SSE)──►  mcp-server
                                    server  ──HTTPS──►               Anthropic API
```

- **stdio mode**: `server` spawns `mcp-server` as a child process. Both must be on the same machine.
- **SSE mode**: `server` connects to `mcp-server` over HTTP. They can run on separate machines.
