/**
 * API client for the server service.
 * All fetch calls to the backend go through this file.
 * The base URL is controlled by NEXT_PUBLIC_API_URL.
 */

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3002";

/**
 * Sends a user message to Claude and returns Claude's response.
 * @param {string} sessionId - The conversation session identifier.
 * @param {string} message - The user's message text.
 * @returns {Promise<{ sessionId: string, response: string, toolCallsMade: Array }>}
 */
export async function sendMessage(sessionId, message) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, message }),
  });
  if (!res.ok) {
    throw new Error(`Chat request failed with status ${res.status}`);
  }
  return res.json();
}

/**
 * Fetches the raw conversation history for a session from the server.
 * @param {string} sessionId - The session identifier.
 * @returns {Promise<{ sessionId: string, messages: Array }>}
 */
export async function fetchHistory(sessionId) {
  const res = await fetch(
    `${BASE_URL}/api/history/${encodeURIComponent(sessionId)}`
  );
  if (!res.ok) {
    throw new Error(`History fetch failed with status ${res.status}`);
  }
  return res.json();
}

/**
 * Resumes a paused agent loop with the user's tool confirmation decisions.
 * @param {string} sessionId - The conversation session identifier.
 * @param {Array<{ toolUseId: string, allowed: boolean }>} decisions - One per confirmed tool.
 * @returns {Promise<{ sessionId: string, response: string, toolCallsMade: Array }>}
 */
export async function confirmToolCalls(sessionId, decisions) {
  const res = await fetch(`${BASE_URL}/api/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, decisions }),
  });
  if (!res.ok) {
    throw new Error(`Confirm request failed with status ${res.status}`);
  }
  return res.json();
}

/**
 * Fetches the list of files available as MCP resources from the server.
 * @returns {Promise<{ files: Array<{ filename: string, mimeType: string, uri: string }> }>}
 */
export async function fetchFiles() {
  const res = await fetch(`${BASE_URL}/api/files`);
  if (!res.ok) {
    throw new Error(`Files fetch failed with status ${res.status}`);
  }
  return res.json();
}

/**
 * Fetches the list of MCP prompts available from the server.
 * @returns {Promise<{ prompts: Array<{ name: string, description: string }> }>}
 */
export async function fetchPrompts() {
  const res = await fetch(`${BASE_URL}/api/prompts`);
  if (!res.ok) {
    throw new Error(`Prompts fetch failed with status ${res.status}`);
  }
  return res.json();
}

/**
 * Deletes all history for a session on the server.
 * @param {string} sessionId - The session identifier to clear.
 * @returns {Promise<{ sessionId: string, cleared: boolean }>}
 */
export async function clearHistory(sessionId) {
  const res = await fetch(
    `${BASE_URL}/api/history/${encodeURIComponent(sessionId)}`,
    { method: "DELETE" }
  );
  if (!res.ok) {
    throw new Error(`History clear failed with status ${res.status}`);
  }
  return res.json();
}
