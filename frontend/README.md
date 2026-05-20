# frontend

Next.js chat interface. Sends user messages to the `server` `/api/chat` endpoint and streams or renders the assistant reply. No direct connection to `mcp-server` or Anthropic.

---

## Prerequisites

- Node.js 20+
- npm 10+
- `server` running and reachable at `NEXT_PUBLIC_API_URL`

---

## Installation

```bash
cd frontend
npm install
```

---

## Environment Variables

Copy `.env.example` to `.env` (or `.env.local`) and fill in values.

| Variable | Description | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Base URL of the server service | `http://localhost:3002` |

> Variables prefixed with `NEXT_PUBLIC_` are inlined into the browser bundle at build time. Do **not** put secrets here.

---

## Running Locally

**Development (with hot reload):**
```bash
npm run dev
```

The app is available at `http://localhost:3000`.

**Production build:**
```bash
npm run build
npm start
```

---

## Deployment

1. Set `NEXT_PUBLIC_API_URL` to the public URL of the deployed `server`.
2. Run `npm run build` then `npm start`, or deploy to Vercel / any Node-capable host.

---

## How It Connects to Other Services

```
browser  ──HTTP POST──►  frontend (Next.js API routes or client fetch)
                         ──HTTP POST /api/chat──►  server
```

All communication from the browser goes through the `server` service. The Anthropic API key and MCP connection details never reach the browser.
