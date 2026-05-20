/**
 * Resolves @filename references in a user message using the MCP Resource protocol.
 * For each @filename mention, reads the file via readResource() and injects its
 * content into the message before it is sent to Claude.
 *
 * Claude receives the actual file content, never the raw @filename syntax.
 */

import { readResource } from "../mcp/client.js";

// Matches @filename.ext patterns (word characters, dots, hyphens — no spaces or slashes).
const AT_MENTION_PATTERN = /@([\w.-]+)/g;

/**
 * Parses @filename mentions from a user message, reads each file as an MCP
 * resource, and builds a final message string with file contents injected.
 * Files that cannot be read are silently skipped.
 *
 * @param {string} message - The raw user message, possibly containing @filename references.
 * @returns {Promise<{ finalMessage: string, resourcesUsed: Array<{ filename: string, content: string }> }>}
 */
export async function resolveResources(message) {
  // Collect unique filenames from all @mention occurrences.
  const uniqueFilenames = [
    ...new Set([...message.matchAll(AT_MENTION_PATTERN)].map((m) => m[1])),
  ];

  if (uniqueFilenames.length === 0) {
    return { finalMessage: message, resourcesUsed: [] };
  }

  const resourcesUsed = [];

  for (const filename of uniqueFilenames) {
    try {
      const result = await readResource(`file:///${filename}`);
      const text = result.contents?.[0]?.text;
      if (text !== undefined) {
        resourcesUsed.push({ filename, content: text });
      }
    } catch {
      // File does not exist or could not be read — skip it silently.
    }
  }

  if (resourcesUsed.length === 0) {
    return { finalMessage: message, resourcesUsed: [] };
  }

  // Build XML-style file content blocks so Claude can identify each file clearly.
  const fileSections = resourcesUsed
    .map(({ filename, content }) => `<file name="${filename}">\n${content}\n</file>`)
    .join("\n\n");

  // Strip the @mentions from the original message before appending it.
  const cleanedMessage = message.replace(AT_MENTION_PATTERN, "").trim();

  const finalMessage = `${fileSections}\n\n${cleanedMessage}`;

  return { finalMessage, resourcesUsed };
}
