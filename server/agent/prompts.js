/**
 * Resolves /commandname references in user messages using the MCP Prompt protocol.
 * When a message begins with /promptname (optionally followed by @filename),
 * fetches the prompt template from mcp-server, resolves the file resource,
 * and builds the fully constructed message for Claude.
 *
 * Claude receives the file content + prompt instruction — never the raw /syntax.
 */

import { getPrompt } from "../mcp/client.js";
import { resolveResources } from "./resources.js";

/** Matches a /commandname at the start of a message. */
const SLASH_COMMAND_PATTERN = /^\/(\w+)/;

/** Matches the first @filename occurrence in a message. */
const AT_MENTION_PATTERN = /@([\w.-]+)/;

/**
 * Checks whether the message starts with a /command, and if so, expands the
 * MCP prompt template and resolves any @file resource into a final message string.
 *
 * Returns { finalMessage: null, ... } when no /command is found, so the caller
 * can fall through to the standard @mention resource resolution path.
 *
 * @param {string} message - The raw user message.
 * @returns {Promise<{
 *   finalMessage: string | null,
 *   promptUsed: { name: string, filename: string | null } | null,
 *   resourcesUsed: Array<{ filename: string, content: string }>
 * }>}
 */
export async function resolvePrompt(message) {
  const commandMatch = message.match(SLASH_COMMAND_PATTERN);
  if (!commandMatch) {
    return { finalMessage: null, promptUsed: null, resourcesUsed: [] };
  }

  const promptName = commandMatch[1];

  // Extract the first @filename from the message, if present.
  const filenameMatch = message.match(AT_MENTION_PATTERN);
  const filename = filenameMatch ? filenameMatch[1] : null;

  // Fetch the prompt template from mcp-server. If the name is not recognised,
  // treat the message as a normal message and let the caller handle it.
  let promptText;
  try {
    const result = await getPrompt(promptName, filename ? { filename } : {});
    promptText = result.messages
      .filter((m) => m.content.type === "text")
      .map((m) => m.content.text)
      .join("\n");
  } catch {
    // Unknown prompt name — fall through to normal processing.
    return { finalMessage: null, promptUsed: null, resourcesUsed: [] };
  }

  // Resolve the @filename resource so we can inject its content.
  const { resourcesUsed } = filename
    ? await resolveResources(`@${filename}`)
    : { resourcesUsed: [] };

  // Build the final message: file content first, then the prompt instruction.
  let finalMessage;
  if (resourcesUsed.length > 0) {
    const fileSections = resourcesUsed
      .map(({ filename: fn, content }) => `<file name="${fn}">\n${content}\n</file>`)
      .join("\n\n");
    finalMessage = `${fileSections}\n\n${promptText}`;
  } else {
    finalMessage = promptText;
  }

  return {
    finalMessage,
    promptUsed: { name: promptName, filename },
    resourcesUsed,
  };
}
