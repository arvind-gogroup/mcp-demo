/**
 * Agentic loop: sends messages to Claude, handles tool calls via MCP,
 * and returns the final text response.
 * Loops until Claude returns a response with no tool calls.
 *
 * Message flow per turn:
 *   1. Load history for sessionId, append the new user message.
 *   2. Send messages + available tools to the Anthropic Messages API.
 *   3. If the response contains tool_use blocks, execute each via MCP,
 *      append both the assistant message and the tool results to history,
 *      then repeat from step 2.
 *   4. When the response is text-only (stop_reason = "end_turn"),
 *      save the final history and return the response text.
 */

import Anthropic from "@anthropic-ai/sdk";
import { loadHistory, saveHistory } from "../conversation/store.js";
import { getTools, callTool } from "../mcp/client.js";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL = "claude-sonnet-4-20250514";
const MAX_TOKENS = 1000;

/**
 * Converts an MCP tool descriptor to the Anthropic tool format.
 * The only difference is that MCP uses "inputSchema" while Anthropic uses "input_schema".
 * @param {import("@modelcontextprotocol/sdk/types.js").Tool} mcpTool
 * @returns {{ name: string, description: string, input_schema: object }}
 */
function toAnthropicTool(mcpTool) {
  return {
    name: mcpTool.name,
    description: mcpTool.description,
    input_schema: mcpTool.inputSchema,
  };
}

/**
 * Runs the agentic loop for one user turn.
 * Loads conversation history, sends messages to Claude, resolves any tool calls
 * via MCP, and returns the final reply along with a log of all tool calls made.
 *
 * @param {string} sessionId - Identifies the conversation to load and save history for.
 * @param {string} userMessage - The new message from the user.
 * @returns {Promise<{ response: string, toolCallsMade: Array<{ tool: string, args: object, result: string }> }>}
 */
export async function runAgentLoop(sessionId, userMessage) {
  const history = await loadHistory(sessionId);

  // Working copy of the message array — we'll push onto this as the loop runs.
  const messages = [...history, { role: "user", content: userMessage }];

  const anthropicTools = getTools().map(toAnthropicTool);

  /** @type {Array<{ tool: string, args: object, result: string }>} */
  const toolCallsMade = [];

  // Keep calling Anthropic until it stops requesting tool use.
  while (true) {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      tools: anthropicTools,
      messages,
    });

    const toolUseBlocks = response.content.filter((block) => block.type === "tool_use");

    if (response.stop_reason !== "tool_use" || toolUseBlocks.length === 0) {
      // No more tool calls — extract the final text and persist.
      const textBlock = response.content.find((block) => block.type === "text");
      const responseText = textBlock ? textBlock.text : "";

      messages.push({ role: "assistant", content: response.content });
      await saveHistory(sessionId, messages);

      return { response: responseText, toolCallsMade };
    }

    // Append the assistant's message (which contains the tool_use blocks) to history.
    messages.push({ role: "assistant", content: response.content });

    // Execute every requested tool call and collect results.
    const toolResults = [];
    for (const toolUse of toolUseBlocks) {
      let resultText;
      try {
        resultText = await callTool(toolUse.name, toolUse.input);
      } catch (error) {
        console.error(`Tool call "${toolUse.name}" failed:`, error);
        resultText = `Error: ${error.message}`;
      }

      toolCallsMade.push({ tool: toolUse.name, args: toolUse.input, result: resultText });

      toolResults.push({
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: resultText,
      });
    }

    // Feed all tool results back as a single user message, then loop.
    messages.push({ role: "user", content: toolResults });
  }
}
