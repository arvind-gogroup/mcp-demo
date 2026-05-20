/**
 * The chat page — the single page of this application.
 *
 * Responsibilities:
 *   - Generate and persist a sessionId in localStorage on first load.
 *   - Load conversation history from the server on mount.
 *   - Run the send → receive cycle and update local message state.
 *   - Provide a "New conversation" button that clears history and resets state.
 *
 * UI message shape:
 *   { role: "user" | "assistant", text: string, toolCallsMade: Array }
 *
 * Raw Anthropic messages (from GET /api/history) are converted to this shape.
 * The toolCallsMade field is populated only for live responses, not history.
 */

"use client";

import { useState, useEffect } from "react";
import MessageList from "../components/MessageList";
import ChatInput from "../components/ChatInput";
import { sendMessage, fetchHistory, clearHistory } from "../lib/api";

/**
 * Converts raw Anthropic message objects from the history API into the UI
 * message format. Skips tool_result user messages (content is an array).
 * @param {Array} rawMessages - Array of Anthropic message objects.
 * @returns {Array<{ role: string, text: string, toolCallsMade: Array }>}
 */
function convertHistory(rawMessages) {
  const uiMessages = [];

  for (const msg of rawMessages) {
    if (msg.role === "user") {
      // Tool result messages have array content — skip them, they're not user prose.
      if (typeof msg.content === "string") {
        uiMessages.push({ role: "user", text: msg.content, toolCallsMade: [] });
      }
    } else if (msg.role === "assistant") {
      // Content may be a string or an array of typed blocks.
      let text = "";
      if (typeof msg.content === "string") {
        text = msg.content;
      } else if (Array.isArray(msg.content)) {
        const textBlock = msg.content.find((b) => b.type === "text");
        text = textBlock ? textBlock.text : "";
      }
      // Skip assistant turns that were pure tool_use with no text.
      if (text) {
        uiMessages.push({ role: "assistant", text, toolCallsMade: [] });
      }
    }
  }

  return uiMessages;
}

/**
 * The main chat page component.
 * Manages session state, message list, loading state, and error display.
 */
export default function ChatPage() {
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // On mount: restore or create a sessionId, then fetch history.
  useEffect(() => {
    const stored = localStorage.getItem("chatSessionId");
    const id = stored || crypto.randomUUID();
    if (!stored) {
      localStorage.setItem("chatSessionId", id);
    }
    setSessionId(id);

    fetchHistory(id)
      .then(({ messages: raw }) => setMessages(convertHistory(raw)))
      .catch((err) => {
        // Non-fatal — history just starts empty.
        console.error("Could not load history:", err);
      });
  }, []);

  /**
   * Handles a new message from the user.
   * Optimistically appends the user message, calls the server, then appends
   * Claude's reply. Rolls back the optimistic message on failure.
   * @param {string} message - The user's input text.
   */
  async function handleSend(message) {
    if (!sessionId || isLoading) return;

    setError(null);
    setIsLoading(true);

    // Show the user's message immediately before the network call returns.
    const userMsg = { role: "user", text: message, toolCallsMade: [] };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const data = await sendMessage(sessionId, message);
      const assistantMsg = {
        role: "assistant",
        text: data.response,
        toolCallsMade: data.toolCallsMade ?? [],
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      console.error("Send failed:", err);
      setError("Could not reach the server. Please try again.");
      // Remove the optimistically added user message so the user can retry.
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  }

  /**
   * Resets the conversation: deletes server-side history, generates a new
   * sessionId, and clears all local UI state.
   */
  async function handleNewConversation() {
    if (!sessionId) return;

    try {
      await clearHistory(sessionId);
    } catch (err) {
      // Non-fatal — proceed with local reset even if the server call failed.
      console.error("Could not clear history on server:", err);
    }

    const newId = crypto.randomUUID();
    localStorage.setItem("chatSessionId", newId);
    setSessionId(newId);
    setMessages([]);
    setError(null);
  }

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <h1 className="text-base font-semibold text-gray-900">Claude Chat</h1>
        <button
          onClick={handleNewConversation}
          className="rounded border border-gray-300 px-3 py-1 text-sm text-gray-500 hover:bg-gray-50 hover:text-gray-700"
        >
          New conversation
        </button>
      </header>

      {/* Scrollable message area */}
      <MessageList messages={messages} isLoading={isLoading} />

      {/* Inline error banner — shown between the message list and the input */}
      {error && (
        <div className="border-t border-red-100 bg-red-50 px-4 py-2 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Fixed chat input */}
      <ChatInput onSend={handleSend} isLoading={isLoading} />
    </div>
  );
}
