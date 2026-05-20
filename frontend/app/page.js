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

import { useState, useEffect, useRef } from "react";
import MessageList from "../components/MessageList";
import ChatInput from "../components/ChatInput";
import FilesPanel from "../components/FilesPanel";
import ToolConfirmationDialog from "../components/ToolConfirmationDialog";
import { sendMessage, fetchHistory, clearHistory, confirmToolCalls, fetchFiles, fetchPrompts } from "../lib/api";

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
  const [files, setFiles] = useState([]);
  const [prompts, setPrompts] = useState([]);
  // Confirmations for destructive tools (writeFile, deleteFile).
  // pendingConfirmations holds the full list; confirmDecisions accumulates
  // user choices one by one. The current index equals confirmDecisions.length.
  const [pendingConfirmations, setPendingConfirmations] = useState([]);
  const [confirmDecisions, setConfirmDecisions] = useState([]);

  // Ref to the ChatInput — used by FilesPanel to insert @filename into the input.
  const chatInputRef = useRef(null);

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

    // Load available MCP resource files for the autocomplete and files panel.
    fetchFiles()
      .then(({ files: availableFiles }) => setFiles(availableFiles))
      .catch((err) => {
        // Non-fatal — files panel just shows nothing.
        console.error("Could not load files:", err);
      });

    // Load available MCP prompts for the autocomplete and prompts panel.
    fetchPrompts()
      .then(({ prompts: availablePrompts }) => setPrompts(availablePrompts))
      .catch((err) => {
        // Non-fatal — prompts panel just shows nothing.
        console.error("Could not load prompts:", err);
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
      if (data.pendingConfirmations?.length > 0) {
        // Pause here — keep isLoading true so the input stays blocked while
        // the confirmation dialog is open. handleConfirmation will clear it.
        setPendingConfirmations(data.pendingConfirmations);
        setConfirmDecisions([]);
      } else {
        const assistantMsg = {
          role: "assistant",
          text: data.response,
          toolCallsMade: data.toolCallsMade ?? [],
          resourcesUsed: data.resourcesUsed ?? [],
          finalPrompt: data.finalPrompt ?? "",
          promptUsed: data.promptUsed ?? null,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setIsLoading(false);
      }
    } catch (err) {
      console.error("Send failed:", err);
      setError("Could not reach the server. Please try again.");
      // Remove the optimistically added user message so the user can retry.
      setMessages((prev) => prev.slice(0, -1));
      setIsLoading(false);
    }
  }

  /**
   * Called when the user clicks Allow or Deny on the confirmation dialog.
   * Accumulates decisions one by one. Once all are resolved, sends them to
   * /api/confirm to resume the agent loop and display Claude's response.
   * @param {boolean} allowed - Whether the user approved the current tool call.
   */
  async function handleConfirmation(allowed) {
    const current = pendingConfirmations[confirmDecisions.length];
    const newDecisions = [...confirmDecisions, { toolUseId: current.toolUseId, allowed }];

    if (newDecisions.length < pendingConfirmations.length) {
      // More confirmations to resolve — advance the dialog to the next one.
      setConfirmDecisions(newDecisions);
      return;
    }

    // All resolved — clear the dialog and send decisions to the server.
    setPendingConfirmations([]);
    setConfirmDecisions([]);

    try {
      const data = await confirmToolCalls(sessionId, newDecisions);
      if (data.pendingConfirmations?.length > 0) {
        // Another round of confirmations (e.g. Claude called more tools).
        setPendingConfirmations(data.pendingConfirmations);
        setConfirmDecisions([]);
      } else {
        const assistantMsg = {
          role: "assistant",
          text: data.response,
          toolCallsMade: data.toolCallsMade ?? [],
          resourcesUsed: data.resourcesUsed ?? [],
          finalPrompt: data.finalPrompt ?? "",
          promptUsed: data.promptUsed ?? null,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setIsLoading(false);
      }
    } catch (err) {
      console.error("Confirm failed:", err);
      setError("Could not reach the server. Please try again.");
      setIsLoading(false);
    }
  }

  /**
   * Inserts @filename into the chat input when a file is clicked in FilesPanel.
   * @param {string} filename - The filename to insert (without the @ prefix).
   */
  function handleFileSelect(filename) {
    chatInputRef.current?.insertText("@" + filename);
  }

  /**
   * Inserts /promptname into the chat input when a prompt is clicked in FilesPanel.
   * @param {string} name - The prompt name to insert (without the / prefix).
   */
  function handlePromptSelect(name) {
    chatInputRef.current?.insertText("/" + name);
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
    setPendingConfirmations([]);
    setConfirmDecisions([]);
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

      {/* Main content area: chat on the left, files panel on the right */}
      <div className="flex flex-1 overflow-hidden">
        {/* Chat column */}
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Scrollable message area */}
          <MessageList messages={messages} isLoading={isLoading} />

          {/* Inline error banner — shown between the message list and the input */}
          {error && (
            <div className="border-t border-red-100 bg-red-50 px-4 py-2 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* Chat input — also disabled while a confirmation dialog is open */}
          <ChatInput
            ref={chatInputRef}
            onSend={handleSend}
            isLoading={isLoading || pendingConfirmations.length > 0}
            files={files}
            prompts={prompts}
          />
        </div>

        {/* Files panel — lists MCP resources and prompts; clicking inserts @filename or /promptname */}
        <FilesPanel
          files={files}
          onFileSelect={handleFileSelect}
          prompts={prompts}
          onPromptSelect={handlePromptSelect}
        />
      </div>

      {/* Tool confirmation modal — shown one at a time for writeFile / deleteFile */}
      {pendingConfirmations.length > 0 && (
        <ToolConfirmationDialog
          confirmation={pendingConfirmations[confirmDecisions.length]}
          index={confirmDecisions.length}
          total={pendingConfirmations.length}
          onAllow={() => handleConfirmation(true)}
          onDeny={() => handleConfirmation(false)}
        />
      )}
    </div>
  );
}
