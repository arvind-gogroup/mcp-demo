/**
 * Persists conversation history to a JSON file.
 * Each conversation is stored as an array of messages keyed by sessionId.
 * File path is controlled by CONVERSATION_FILE_PATH env var.
 *
 * File format:
 *   {
 *     "<sessionId>": [ <Anthropic message objects> ... ],
 *     ...
 *   }
 */

import fs from "fs/promises";
import path from "path";

/**
 * Returns the resolved path to the conversation JSON file.
 * @returns {string}
 */
function getFilePath() {
  return path.resolve(process.env.CONVERSATION_FILE_PATH || "./data/conversation.json");
}

/**
 * Reads and parses the conversation file.
 * Returns an empty object if the file does not exist or cannot be parsed.
 * @returns {Promise<Record<string, Array>>}
 */
async function readFile() {
  const filePath = getFilePath();
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    // File missing or malformed — start fresh
    return {};
  }
}

/**
 * Writes the full conversations object back to the file.
 * Creates the directory if it does not exist.
 * @param {Record<string, Array>} data - The full conversations object.
 * @returns {Promise<void>}
 */
async function writeFile(data) {
  const filePath = getFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

/**
 * Loads the message history for a session.
 * @param {string} sessionId - The session identifier.
 * @returns {Promise<Array>} The message array, or [] if none exists.
 */
export async function loadHistory(sessionId) {
  const data = await readFile();
  return data[sessionId] ?? [];
}

/**
 * Saves the message history for a session, overwriting any previous history.
 * @param {string} sessionId - The session identifier.
 * @param {Array} messages - The complete message array to persist.
 * @returns {Promise<void>}
 */
export async function saveHistory(sessionId, messages) {
  const data = await readFile();
  data[sessionId] = messages;
  await writeFile(data);
}

/**
 * Removes all history for a session.
 * No-ops silently if the sessionId does not exist.
 * @param {string} sessionId - The session identifier.
 * @returns {Promise<void>}
 */
export async function clearHistory(sessionId) {
  const data = await readFile();
  delete data[sessionId];
  await writeFile(data);
}
