/**
 * Agentic loop: sends messages to Claude, handles tool calls via MCP,
 * and returns the final text response.
 * Loops until Claude returns a response with no tool calls.
 *
 * Message flow per turn:
 *   1. Load history for sessionId, append the new user message.
 *   2. Send messages + available tools to the Anthropic Messages API.
 *   3. If the response contains tool_use blocks, check if any require user
 *      confirmation (writeFile, deleteFile). If so, save state and return
 *      pendingConfirmations for the caller to resolve via resumeAgentLoop.
 *   4. Otherwise execute each tool via MCP, feed results back, and repeat
 *      from step 2 until Claude returns end_turn.
 */

import Anthropic from "@anthropic-ai/sdk";
import { loadHistory, saveHistory } from "../conversation/store.js";
import { getTools, callTool } from "../mcp/client.js";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL = "claude-sonnet-4-20250514";
const MAX_TOKENS = 1000;

// Tools that must pause execution and wait for explicit user approval.
const TOOLS_NEEDING_CONFIRMATION = new Set(["writeFile", "deleteFile"]);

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
 * Inner loop that runs after the messages array is already initialised.
 * Shared by runAgentLoop (first turn) and resumeAgentLoop (after confirmation).
 *
 * @param {string} sessionId
 * @param {Array} messages - Mutable working copy; will be appended to in place.
 * @param {Array<{ tool: string, args: object, result: string }>} toolCallsMade - Accumulator passed in from the caller.
 * @returns {Promise<{ response: string|null, toolCallsMade: Array, pendingConfirmations?: Array }>}
 */
async function continueLoop(sessionId, messages, toolCallsMade) {
  const anthropicTools = getTools().map(toAnthropicTool);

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

    // If any tool in this batch needs confirmation, pause and surface them to the caller.
    const confirmableBlocks = toolUseBlocks.filter((b) =>
      TOOLS_NEEDING_CONFIRMATION.has(b.name)
    );
    if (confirmableBlocks.length > 0) {
      // Save the partial state (including the pending tool_use message) so
      // resumeAgentLoop can reload it and continue after the user decides.
      await saveHistory(sessionId, messages);
      return {
        response: null,
        toolCallsMade,
        pendingConfirmations: confirmableBlocks.map((b) => ({
          toolUseId: b.id,
          toolName: b.name,
          args: b.input,
        })),
      };
    }

    // All tools in this batch are safe to run without confirmation.
    const toolResults = [];
    for (const toolUse of toolUseBlocks) {
      let resultText;
      let samplingEvents = [];
      try {
        ({ text: resultText, samplingEvents } = await callTool(toolUse.name, toolUse.input));
      } catch (error) {
        console.error(`Tool call "${toolUse.name}" failed:`, error);
        resultText = `Error: ${error.message}`;
      }

      toolCallsMade.push({ type: "tool", tool: toolUse.name, args: toolUse.input, result: resultText });
      // Append any sampling events that fired during this tool call.
      toolCallsMade.push(...samplingEvents);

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

/**
 * Runs the agentic loop for one user turn.
 * Loads conversation history, sends messages to Claude, resolves any tool calls
 * via MCP, and returns the final reply along with a log of all tool calls made.
 * If a tool requires user confirmation, returns pendingConfirmations instead of
 * a response — the caller should then invoke resumeAgentLoop with user decisions.
 *
 * @param {string} sessionId - Identifies the conversation to load and save history for.
 * @param {string} userMessage - The new message from the user.
 * @returns {Promise<{ response: string|null, toolCallsMade: Array, pendingConfirmations?: Array }>}
 */
export async function runAgentLoop(sessionId, userMessage) {
  const history = await loadHistory(sessionId);
  const messages = [...history, { role: "user", content: userMessage }];
  return continueLoop(sessionId, messages, []);
}

/**
 * Resumes the agentic loop after the user has resolved pending tool confirmations.
 * Loads the saved history (which ends with the paused assistant tool_use message),
 * applies user decisions, then continues the loop until Claude returns end_turn.
 *
 * @param {string} sessionId - Identifies the conversation to resume.
 * @param {Array<{ toolUseId: string, allowed: boolean }>} decisions - One entry per confirmed tool.
 * @returns {Promise<{ response: string|null, toolCallsMade: Array, pendingConfirmations?: Array }>}
 */
export async function resumeAgentLoop(sessionId, decisions) {
  const messages = await loadHistory(sessionId);

  // The last message is the assistant's tool_use message saved at the pause point.
  const lastMessage = messages[messages.length - 1];
  const toolUseBlocks = lastMessage.content.filter((b) => b.type === "tool_use");

  const toolCallsMade = [];
  const toolResults = [];

  for (const toolUse of toolUseBlocks) {
    let resultText;
    let samplingEvents = [];

    if (TOOLS_NEEDING_CONFIRMATION.has(toolUse.name)) {
      const decision = decisions.find((d) => d.toolUseId === toolUse.id);
      if (!decision || !decision.allowed) {
        resultText = "The action was denied by the user.";
      } else {
        try {
          ({ text: resultText, samplingEvents } = await callTool(toolUse.name, toolUse.input));
        } catch (error) {
          console.error(`Tool call "${toolUse.name}" failed:`, error);
          resultText = `Error: ${error.message}`;
        }
        toolCallsMade.push({ type: "tool", tool: toolUse.name, args: toolUse.input, result: resultText });
        toolCallsMade.push(...samplingEvents);
      }
    } else {
      // Non-confirming tool in a mixed batch — execute automatically.
      try {
        ({ text: resultText, samplingEvents } = await callTool(toolUse.name, toolUse.input));
      } catch (error) {
        console.error(`Tool call "${toolUse.name}" failed:`, error);
        resultText = `Error: ${error.message}`;
      }
      toolCallsMade.push({ type: "tool", tool: toolUse.name, args: toolUse.input, result: resultText });
      toolCallsMade.push(...samplingEvents);
    }

    toolResults.push({
      type: "tool_result",
      tool_use_id: toolUse.id,
      content: resultText,
    });
  }

  messages.push({ role: "user", content: toolResults });
  return continueLoop(sessionId, messages, toolCallsMade);
}
