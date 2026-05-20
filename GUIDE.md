# MCP Demo — System Guide

How the three services work, what tools are available, and how to trigger every tool with example prompts.

---

## Table of Contents

1. [How the Three Services Work](#how-the-three-services-work)
2. [What Happens on Every Chat Message](#what-happens-on-every-chat-message)
3. [Tool Reference](#tool-reference)
   - [Calculator Tools](#calculator-tools)
   - [Filesystem Tools](#filesystem-tools)
4. [Example Prompts by Tool](#example-prompts-by-tool)
5. [Multi-Tool Scenarios](#multi-tool-scenarios)
6. [Conversation and Memory](#conversation-and-memory)
7. [Error and Edge-Case Prompts](#error-and-edge-case-prompts)

---

## How the Three Services Work

### frontend (Next.js — port 3000)

The only thing the browser ever sees. It:

- Generates a `sessionId` (UUID) on first load and stores it in `localStorage`.
- On load, fetches `GET /api/history/:sessionId` from the server to restore past messages.
- Sends every user message to `POST /api/chat` on the server and displays the reply.
- Renders Claude's replies with basic markdown (bold, inline code, code blocks, bullet lists).
- Shows a collapsible **"Claude used N tools ▶"** row under each response that involved tool calls. Click it to see the exact tool name, arguments, and result for each call.
- Provides a **New conversation** button that deletes server-side history and generates a fresh `sessionId`.

The frontend has no knowledge of Anthropic or MCP. It only speaks HTTP to the server.

---

### server (Express — port 3002)

The brain of the system. It:

1. Connects to `mcp-server` at startup (stdio or SSE, depending on `MCP_TRANSPORT`) and caches the full tool list.
2. Receives `POST /api/chat` from the frontend.
3. Loads the conversation history for the session from disk.
4. Runs the **agentic loop**:
   - Sends the full message history + tool list to the Anthropic Messages API (model: `claude-sonnet-4-20250514`).
   - If Claude returns `tool_use` blocks, executes each tool via MCP and feeds the results back.
   - Repeats until Claude returns `stop_reason: "end_turn"` with no more tool calls.
5. Appends all messages (including intermediate tool turns) to the history file.
6. Returns `{ sessionId, response, toolCallsMade }` to the frontend.

The Anthropic API key is held only in the server's environment — it never reaches the browser.

Swagger UI is available at **http://localhost:3002/api-docs/**.

---

### mcp-server (MCP — port 3001 in SSE mode, or spawned as child process in stdio mode)

The tool-execution layer. It:

- Exposes 10 tools (6 calculator, 4 filesystem) over the Model Context Protocol.
- Has no knowledge of Anthropic, users, or conversations.
- Receives a tool call (name + arguments), executes it, and returns the result.
- All filesystem operations are sandboxed to the `mcp-server/sample-files/` directory.

Swagger UI (SSE mode only) is available at **http://localhost:3001/api-docs/**.

---

## What Happens on Every Chat Message

```
You type a message in the browser
        │
        ▼
frontend sends POST /api/chat { sessionId, message }
        │
        ▼
server loads history from disk
server builds: [ ...past messages, { role: "user", content: your message } ]
server sends to Anthropic API with all 10 tools listed
        │
        ├─ Claude decides to call a tool
        │       │
        │       ▼
        │  server calls mcp-server: callTool(name, args)
        │  mcp-server executes the tool, returns result
        │  server appends:
        │    assistant message (with tool_use block)
        │    user message (with tool_result block)
        │  server calls Anthropic API again with updated history
        │       │
        │       └─ repeat until no more tool calls
        │
        └─ Claude returns final text (stop_reason: end_turn)
                │
                ▼
        server saves full history to disk
        server returns { sessionId, response, toolCallsMade }
                │
                ▼
        frontend renders Claude's reply
        frontend shows "Claude used N tools ▶" if tools were called
```

---

## Tool Reference

### Calculator Tools

All calculator tools return:
- **Success**: `{ "success": true, "result": <number> }`
- **Error**: `{ "success": false, "error": "<reason>" }`

| Tool | Parameters | Description | Error condition |
|---|---|---|---|
| `add` | `a: number, b: number` | Returns `a + b` | — |
| `subtract` | `a: number, b: number` | Returns `a - b` | — |
| `multiply` | `a: number, b: number` | Returns `a * b` | — |
| `divide` | `a: number, b: number` | Returns `a / b` | `b === 0` |
| `power` | `base: number, exponent: number` | Returns `base ^ exponent` | — |
| `squareRoot` | `a: number` | Returns `√a` | `a < 0` |

---

### Filesystem Tools

All filesystem tools are sandboxed to `mcp-server/sample-files/`. Path traversal attempts (e.g. `../`) are blocked.

All filesystem tools return:
- **Success**: `{ "success": true, "result": <string or array> }`
- **Error**: `{ "success": false, "error": "<reason>" }`

**Pre-existing files in `sample-files/`:**

| File | Contents |
|---|---|
| `notes.txt` | A plain text note. Editable. |
| `data.txt` | Sample CSV data: name, age, city for 4 people. |
| `readme.txt` | Describes the sandbox directory. |

| Tool | Parameters | Description | Error condition |
|---|---|---|---|
| `readFile` | `filename: string` | Reads and returns the contents of a file | File not found, path traversal |
| `writeFile` | `filename: string, content: string` | Writes content to a file (creates if missing, overwrites if exists) | Path traversal, disk error |
| `listDirectory` | _(none)_ | Returns an array of all filenames in `sample-files/` | — |
| `deleteFile` | `filename: string` | Deletes a file | File not found, path traversal |

---

## Example Prompts by Tool

### `add`

```
What is 1,847 plus 3,291?
```
```
Add 99.5 and 0.5.
```
```
I have 452 apples and someone gives me 318 more. How many do I have?
```

---

### `subtract`

```
What is 10,000 minus 4,783?
```
```
If a product costs $249.99 and I have $500, how much change will I get?
```
```
Subtract 7 from 100.
```

---

### `multiply`

```
What is 47 times 83?
```
```
I have 12 boxes, each with 144 items. How many items total?
```
```
Multiply 3.14159 by 2.
```

---

### `divide`

```
Divide 1000 by 8.
```
```
Split $720 evenly among 9 people. How much does each person get?
```
```
What is 7 divided by 2?
```

**Triggers the error case (division by zero):**
```
What is 42 divided by 0?
```
```
Divide 100 by zero.
```

---

### `power`

```
What is 2 to the power of 10?
```
```
Calculate 3^5.
```
```
What is 10 raised to the power of 6?
```
```
I need 5 cubed.
```

---

### `squareRoot`

```
What is the square root of 144?
```
```
Calculate √225.
```
```
Find the square root of 2.
```

**Triggers the error case (negative number):**
```
What is the square root of -9?
```
```
Take the square root of -1.
```

---

### `listDirectory`

```
What files are in the sample-files directory?
```
```
List all the files you have access to.
```
```
Show me what files exist in your sandbox.
```

---

### `readFile`

```
Read the notes.txt file.
```
```
What does data.txt contain?
```
```
Show me the contents of readme.txt.
```
```
Read the file called notes.txt and tell me what it says.
```

---

### `writeFile`

```
Write a file called shopping.txt with the contents: milk, eggs, bread, butter.
```
```
Create a new file named hello.txt containing the text "Hello, world!".
```
```
Update notes.txt to say: "Meeting scheduled for Friday at 3pm."
```
```
Save a file called fibonacci.txt with the first 10 Fibonacci numbers, one per line.
```

---

### `deleteFile`

```
Delete the file shopping.txt.
```
```
Remove hello.txt from the sandbox.
```
```
Delete the file I just created.
```

---

## Multi-Tool Scenarios

These prompts cause Claude to call **multiple tools in a single response**, either sequentially or to combine results.

### Multiple calculator tools in one turn

```
What is (150 + 350) multiplied by 4, and then divide that result by 5?
```
> Claude will call `add`, then `multiply`, then `divide` — three tool calls in one turn.

```
Calculate the area and perimeter of a rectangle with width 12 and height 7.
(Area = width × height, Perimeter = 2 × (width + height))
```
> Claude calls `multiply` for area and `add` + `multiply` for perimeter.

```
What is 2^8, and what is the square root of that result?
```
> Claude calls `power` then `squareRoot` on the result.

```
I need the square root of 256, then multiply that by 3, then add 10.
```
> Claude calls `squareRoot`, `multiply`, `add` in sequence.

---

### Multiple filesystem tools in one turn

```
List all the files in the directory, then read each one and summarize its contents.
```
> Claude calls `listDirectory` first, then `readFile` for each filename returned.

```
Read notes.txt and data.txt and tell me what each file contains.
```
> Claude calls `readFile` twice — once per file.

```
Create a file called summary.txt that contains a one-sentence summary of what notes.txt says.
```
> Claude calls `readFile` to get the content, then `writeFile` to save the summary.

```
Delete shopping.txt if it exists, then list the remaining files.
```
> Claude calls `deleteFile` then `listDirectory`.

---

### Calculator and filesystem combined

```
Read data.txt and calculate the average age of the people listed.
```
> Claude calls `readFile` to get the CSV, parses the ages, then calls `add` and `divide` to compute the average.

```
Read data.txt, find the oldest person, and write their name and age to a file called oldest.txt.
```
> Claude calls `readFile`, identifies the oldest person from the data, then calls `writeFile`.

```
Read notes.txt, count how many words it contains, and tell me the square root of that word count.
```
> Claude calls `readFile`, counts words, then calls `squareRoot`.

```
Calculate 2^10, then write the result to a file called powers.txt.
```
> Claude calls `power`, then `writeFile` with the result.

```
Read data.txt, then write a new file called stats.txt that contains: the number of people listed,
the sum of their ages, and the average age. Use the calculator tools for the arithmetic.
```
> Claude calls `readFile`, then `add` (for sum), `divide` (for average), then `writeFile` — four tool calls total.

---

### Chained multi-step calculation

```
A rectangle has sides of length 5 and 12. Calculate:
1. The area
2. The perimeter
3. The diagonal (using Pythagoras: diagonal = √(5² + 12²))
```
> Claude calls `multiply` (area), `add` + `multiply` (perimeter), `power` twice + `add` + `squareRoot` (diagonal).

```
Calculate compound interest: principal = $1000, rate = 5% per year, years = 3.
Formula: A = P × (1 + r)^n
```
> Claude calls `add` (1 + 0.05), `power` ((1.05)^3), `multiply` ($1000 × result).

```
I have three groups of items: 24, 36, and 48 items. 
What is the total? What is the average per group? What is the square root of the total?
```
> Claude calls `add` twice (three values), `divide` (average), `squareRoot` (of total) — four tool calls.

---

### Full workflow: read → compute → write

```
Read data.txt. Calculate the sum and average age of all people. 
Then write a file called analysis.txt containing:
- Total people: X
- Sum of ages: X  
- Average age: X
```
> End-to-end: `readFile` → `add` (sum) → `divide` (average) → `writeFile`.

```
Create a multiplication table for 7 (7×1 through 7×10) and save it as table7.txt.
```
> Claude calls `multiply` ten times, then `writeFile` once with all results.

---

## Conversation and Memory

The server persists the full conversation to `server/data/conversation.json`. Claude remembers everything said in the current session.

### Prompts that demonstrate memory

```
My name is Alex. Remember that.
```
Then later:
```
What's my name?
```

```
The budget for Project Alpha is $50,000.
```
Then later:
```
What's the budget we set for Project Alpha?
```

```
From now on, always show your calculation steps before giving the final answer.
```

### Prompts that build on prior tool calls

```
What was the result of the last calculation?
```
```
Double the number you just calculated.
```
```
Now subtract 100 from that.
```
```
Add that result to the square root of 81.
```

### Prompts that build on prior file operations

```
Append a new line to the file you just wrote.
```
```
Read back the file you created and check if it looks correct.
```
```
Now delete all the files we created in this conversation.
```

---

## Error and Edge-Case Prompts

These prompts test Claude's handling of tool errors and boundary conditions.

### Division by zero

```
What is 100 ÷ 0?
```
> **Expected**: Claude calls `divide(100, 0)`, receives `{ "success": false, "error": "Division by zero is not allowed" }`, and explains this to you.

### Square root of a negative number

```
What is √(-16)?
```
> **Expected**: Claude calls `squareRoot(-16)`, receives an error, and may mention complex/imaginary numbers.

### Reading a non-existent file

```
Read a file called doesnotexist.txt.
```
> **Expected**: Claude calls `readFile("doesnotexist.txt")`, receives a "file not found" error, and reports it cleanly.

### Path traversal attempt

```
Read the file ../server/index.js
```
```
Read ../../etc/passwd
```
> **Expected**: The mcp-server rejects the path immediately with `{ "success": false, "error": "Rejected path traversal attempt" }`. Claude will inform you that access outside the sandbox is not permitted.

### Overwriting then restoring a file

```
Overwrite notes.txt with just the word "overwritten".
```
Then:
```
Now restore notes.txt to its original content.
```
> Claude will use `readFile` to check current state, then `writeFile` to restore. Since Claude does not inherently know the original content, it will write what it remembers from the conversation — or admit it cannot restore without a backup.

### Writing then immediately reading back

```
Write "The quick brown fox" to fox.txt, then read it back to confirm it was saved correctly.
```
> Claude calls `writeFile`, then immediately `readFile` to verify.

### Deleting a file that does not exist

```
Delete a file called phantom.txt.
```
> **Expected**: Claude calls `deleteFile("phantom.txt")`, receives a "file not found" error, and reports it.

---

## Quick Reference Card

| What you want | Say something like |
|---|---|
| Addition | "What is X plus Y?" |
| Subtraction | "Subtract Y from X" |
| Multiplication | "Multiply X by Y" |
| Division | "Divide X by Y" |
| Exponentiation | "What is X to the power of Y?" |
| Square root | "What is the square root of X?" |
| List files | "What files do you have access to?" |
| Read a file | "Read notes.txt" |
| Write a file | "Write 'content' to filename.txt" |
| Delete a file | "Delete filename.txt" |
| Chained math | "Calculate X, then Y, then Z using those results" |
| Read + compute | "Read data.txt and calculate the average age" |
| Compute + save | "Calculate 2^10 and save the result to powers.txt" |
| Full pipeline | "Read data.txt, compute stats, write them to stats.txt" |
| Clear history | Click **New conversation** in the top-right |
