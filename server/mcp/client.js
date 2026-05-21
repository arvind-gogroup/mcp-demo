/**
 * MCP client for connecting to the mcp-server.
 * Supports stdio and SSE transport modes via MCP_TRANSPORT env var.
 * stdio: spawns mcp-server as a child process
 * SSE:   connects to MCP_SERVER_URL over HTTP
 *
 * Call connectMCPClient() once at startup. After that, getTools() and
 * callTool() are safe to call from any request handler.
 *
 * Sampling: this client declares the sampling capability so the mcp-server can
 * delegate LLM calls back here via sampling/createMessage. The handler calls
 * the Anthropic API on behalf of the server. Sampling events are captured
 * per-tool-call and returned alongside the tool result.
 */

import path from "path";
import Anthropic from "@anthropic-ai/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { CreateMessageRequestSchema } from "@modelcontextprotocol/sdk/types.js";

// Module-level singletons — created once, shared across all requests.
// Declare sampling capability so mcp-server is allowed to call createMessage().
const mcpClient = new Client(
  { name: "server", version: "1.0.0" },
  { capabilities: { sampling: {} } }
);

/** Anthropic client used only to fulfil sampling requests from the mcp-server. */
const anthropicForSampling = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Accumulates sampling events fired during a single callTool() invocation.
 * Reset to [] before each callTool call and drained after it resolves.
 * @type {Array<{ type: "sampling", prompt: string, result: string }>}
 */
let pendingSamplingEvents = [];

// Register the sampling handler before connecting — the SDK allows this.
// When mcp-server calls server.server.createMessage(), this handler is invoked.
mcpClient.setRequestHandler(CreateMessageRequestSchema, async (request) => {
  const { messages, maxTokens } = request.params;
  // Capture the first message's text as the prompt for display in the UI.
  const firstContent = messages[0]?.content;
  const promptText =
    typeof firstContent === "string"
      ? firstContent
      : (firstContent?.text ?? "");

  const response = await anthropicForSampling.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: maxTokens ?? 1024,
    messages: messages.map((m) => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content : (m.content?.text ?? ""),
    })),
  });

  const resultText = response.content[0]?.text ?? "";

  pendingSamplingEvents.push({ type: "sampling", prompt: promptText, result: resultText });

  return {
    role: "assistant",
    content: { type: "text", text: resultText },
    model: response.model,
    stopReason: response.stop_reason,
  };
});

/** @type {Array<import("@modelcontextprotocol/sdk/types.js").Tool>} */
let cachedTools = [];

/**
 * Establishes a connection to the mcp-server and caches the tool list.
 * Must be called once before getTools() or callTool() are used.
 * @returns {Promise<void>}
 */
export async function connectMCPClient() {
  const transportMode = process.env.MCP_TRANSPORT || "stdio";
  let transport;

  if (transportMode === "sse") {
    const serverUrl = process.env.MCP_SERVER_URL;
    if (!serverUrl) {
      throw new Error("MCP_SERVER_URL must be set when MCP_TRANSPORT=sse");
    }
    transport = new SSEClientTransport(new URL(serverUrl));
    console.log(`MCP client connecting via SSE to ${serverUrl}`);
  } else {
    // stdio mode: spawn mcp-server as a child process.
    // Resolve path relative to the server's working directory.
    const mcpServerPath = path.resolve(process.cwd(), "../mcp-server/src/index.js");
    transport = new StdioClientTransport({
      command: "node",
      args: [mcpServerPath],
      // Force stdio mode on the child process regardless of its own .env
      env: { ...process.env, MCP_TRANSPORT: "stdio" },
    });
    console.log(`MCP client connecting via stdio (spawning ${mcpServerPath})`);
  }

  await mcpClient.connect(transport);

  // Fetch and cache the tool list once at connection time
  const { tools } = await mcpClient.listTools();
  cachedTools = tools;

  console.log(`MCP client connected. ${cachedTools.length} tools available: ${cachedTools.map((t) => t.name).join(", ")}`);
}

/**
 * Returns the cached list of tools fetched at connection time.
 * @returns {Array<import("@modelcontextprotocol/sdk/types.js").Tool>}
 */
export function getTools() {
  return cachedTools;
}

/**
 * Lists all MCP resources exposed by the mcp-server.
 * Resources represent data (files, records) as opposed to tools which represent actions.
 * @returns {Promise<{ resources: Array<{ uri: string, name: string, mimeType?: string, description?: string }> }>}
 */
export async function listResources() {
  return mcpClient.listResources();
}

/**
 * Reads a single MCP resource by URI and returns its contents.
 * @param {string} uri - The resource URI (e.g. "file:///notes.txt").
 * @returns {Promise<{ contents: Array<{ uri: string, mimeType?: string, text?: string }> }>}
 */
export async function readResource(uri) {
  return mcpClient.readResource({ uri });
}

/**
 * Lists all MCP prompts registered on the mcp-server.
 * @returns {Promise<{ prompts: Array<{ name: string, description?: string, arguments?: Array }> }>}
 */
export async function listPrompts() {
  return mcpClient.listPrompts();
}

/**
 * Retrieves a filled MCP prompt template by name with the given arguments.
 * @param {string} name - The prompt name (e.g. "summarise").
 * @param {Record<string, string>} args - The arguments to fill the template with.
 * @returns {Promise<{ description?: string, messages: Array<{ role: string, content: { type: string, text?: string } }> }>}
 */
export async function getPrompt(name, args) {
  return mcpClient.getPrompt({ name, arguments: args });
}

/**
 * Calls a named tool on the mcp-server and returns the text result plus any
 * sampling events that fired during the tool's execution.
 * @param {string} toolName - The name of the tool to call.
 * @param {Record<string, unknown>} toolArgs - The arguments to pass to the tool.
 * @returns {Promise<{ text: string, samplingEvents: Array<{ type: "sampling", prompt: string, result: string }> }>}
 */
export async function callTool(toolName, toolArgs) {
  // Reset the buffer before this call so events from previous calls don't bleed in.
  pendingSamplingEvents = [];

  const result = await mcpClient.callTool({ name: toolName, arguments: toolArgs });

  // Drain events captured while the tool was executing (e.g. sampling callbacks).
  const samplingEvents = [...pendingSamplingEvents];
  pendingSamplingEvents = [];

  // The MCP spec allows mixed content blocks; we only use text blocks.
  const text = result.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");

  return { text, samplingEvents };
}
