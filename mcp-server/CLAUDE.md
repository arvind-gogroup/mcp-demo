# mcp-server — Claude Context

## Purpose and Role

`mcp-server` is the tool-execution layer of the system. It exposes a set of tools (filesystem operations, calculator) over the Model Context Protocol. It has no knowledge of Anthropic, conversations, or HTTP chat — it only knows how to receive a tool call and return a result.

The `server` service is its only consumer.

---

## File Structure

```
mcp-server/
├── src/
│   ├── index.js              # Entry point — reads MCP_TRANSPORT, starts stdio or SSE
│   └── tools/
│       ├── calculator.js     # add, subtract, multiply, divide, power, squareRoot
│       └── filesystem.js     # readFile, writeFile, listDirectory, deleteFile
├── sample-files/             # Sandbox directory for filesystem tools
│   ├── notes.txt
│   ├── data.txt
│   └── readme.txt
├── package.json
├── .env                      # Local environment variables (not committed)
├── .env.example              # Template for .env
├── README.md                 # Human-facing setup and usage docs
└── CLAUDE.md                 # This file — context for AI-assisted development
```

---

## Key Architectural Decisions

**Single entry point, two transports.** `src/index.js` reads `MCP_TRANSPORT` and calls either `startStdio()` or `startSse()`. No other file needs to know which transport is active.

**Tools are registered via `register*` functions.** Each tools file exports a single `register*(server)` function. `index.js` calls both at startup. Adding a tool means adding a `server.tool(...)` call inside the relevant register function — nothing else changes.

**`ok()` / `fail()` helpers are local to each tools file.** They are identical in both files. They are intentionally not extracted into a shared module — they are two lines each and the rule is no dependency replaceable by 10 lines of code.

**stdio mode is silent.** In stdio mode `console.log` is intentionally omitted from the startup path because stdout is reserved for MCP protocol messages. `console.error` is safe (goes to stderr).

**SSE Swagger scan targets `./src/index.js`.** The `@openapi` JSDoc annotations for `/health` and `/sse` live in `index.js` alongside the route handlers. `swagger-jsdoc` is configured to scan that single file.

**Filesystem tools are scoped to `sample-files/`.** `resolveSafePath()` in `filesystem.js` uses `path.relative()` to detect traversal attempts. It rejects any path whose relative form starts with `..` or is absolute.

---

## Coding Conventions

- ES modules (`"type": "module"` in package.json). Use `import`/`export`, not `require`.
- Every function must have a JSDoc comment: what it does, its params, and its return value.
- Every file must have a top-level comment explaining what it is and its role in the system.
- Inline comments for anything non-obvious (e.g. why stdout is avoided in stdio mode).
- Descriptive variable names. No single-letter variables except loop counters (`i`, `j`).
- No abstraction before it is needed. If a tool handler is three lines, those three lines stay in one place.

---

## Environment Variables

| Variable | What it controls |
|---|---|
| `MCP_TRANSPORT` | Which transport to start: `stdio` (child process) or `sse` (HTTP server) |
| `MCP_SERVER_PORT` | Port the HTTP server listens on when `MCP_TRANSPORT=sse` |

---

## How to Add a New Tool

1. Open the relevant file in `src/tools/` (or create a new one).
2. Add a new `server.tool(name, description, inputSchema, handler)` call inside the `register*` function.
   - `inputSchema` is a plain object with Zod types as values: `{ a: z.number(), b: z.string() }`.
   - `handler` is an `async` function receiving the validated input. Return `ok(result)` or `fail(message)`.
3. If you created a new tools file, export a `register*` function and call it in `src/index.js`.
4. No other file needs to change — the MCP SDK automatically advertises the new tool to clients.

Example:
```js
server.tool(
  "greet",
  "Returns a greeting for the given name",
  { name: z.string().describe("The name to greet") },
  /**
   * Returns a greeting string.
   * @param {{ name: string }} params
   */
  async ({ name }) => ok(`Hello, ${name}!`)
);
```
