# frontend — Claude Context

## Purpose and Role

`frontend` is a Next.js application that renders a chat interface. Its only job is:

1. Accept a message from the user.
2. `POST` it to `server /api/chat`.
3. Display Claude's reply (with optional tool-call disclosure).

It has no knowledge of Anthropic, MCP, or tool execution. All AI logic lives in `server`.

---

## File Structure

```
frontend/
├── app/
│   ├── layout.js           # Root HTML shell, imports globals.css
│   ├── page.js             # The only page — chat interface, session management
│   └── globals.css         # Tailwind directives (@tailwind base/components/utilities)
├── components/
│   ├── ChatInput.js        # Textarea + send button, fixed at screen bottom
│   ├── ClaudeMessage.js    # Left-aligned bubble with markdown rendering
│   ├── MessageList.js      # Scrollable list of user/assistant messages
│   ├── ToolCallIndicator.js# Collapsed "Claude used N tools ▶" row, expandable
│   └── UserMessage.js      # Right-aligned blue bubble, plain text
├── lib/
│   └── api.js              # Thin fetch wrappers: sendMessage, fetchHistory, clearHistory
├── next.config.js          # Minimal Next.js config (no customisation needed)
├── tailwind.config.js      # Content paths for Tailwind class scanning
├── postcss.config.js       # PostCSS plugins: tailwindcss + autoprefixer
├── package.json
├── .env
├── .env.example
├── README.md
└── CLAUDE.md
```

---

## Key Architectural Decisions

**`page.js` owns all state.** Session ID, message list, loading flag, and error string all live in `page.js` as `useState`. No external state library is used. Components receive what they need via props.

**UI message format is separate from the Anthropic message format.** The server stores raw Anthropic message objects. When loading history, `convertHistory()` in `page.js` maps them to the simpler UI shape `{ role, text, toolCallsMade }`. Tool-result user messages (content is an array) are skipped — they are implementation details, not user prose.

**SessionId lives in localStorage, not a cookie or URL.** Generated once with `crypto.randomUUID()` (no `uuid` package needed), stored under `"chatSessionId"`. A new ID is generated when "New conversation" is pressed.

**Optimistic UI for user messages.** The user's message is appended to the list before the fetch resolves. If the fetch fails, it is removed and an error banner is shown. This keeps the UI feeling responsive.

**No API routes.** The frontend calls `server` directly from the browser. There is no `app/api/` directory. `lib/api.js` is the single file that knows the server URL.

**Markdown is rendered without a library.** `ClaudeMessage.js` contains a small `parseMarkdown` function (~70 lines) that handles fenced code blocks, bullet lists, bold, and inline code by building React nodes — no `dangerouslySetInnerHTML`, no XSS risk.

**"use client" is explicit on components that use hooks.** `page.js`, `MessageList`, `ChatInput`, and `ToolCallIndicator` all carry the directive. `UserMessage` and the markdown helpers in `ClaudeMessage` have no hooks and are therefore pure render functions.

---

## Coding Conventions

- Next.js App Router (`app/` directory). No Pages Router.
- Plain `.js` files throughout — no TypeScript, no `.jsx`.
- Every component and function has a JSDoc comment.
- Every file has a top-level comment explaining its role.
- Inline comments for non-obvious behaviour (e.g. why optimistic messages are removed on error).
- Descriptive variable names. No single-letter variables except loop counters.
- Prefer `async/await` over `.then()` chains.

---

## Environment Variables

| Variable | What it controls |
|---|---|
| `NEXT_PUBLIC_API_URL` | Base URL of the `server` service, used in `lib/api.js` for all API calls |
