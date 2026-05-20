/**
 * Text input and send button fixed at the bottom of the screen.
 * Calls onSend(message) when the form is submitted.
 * Disables the textarea and button while a response is loading.
 * Supports Shift+Enter for newlines; Enter alone submits.
 */

"use client";

import { useState } from "react";

/**
 * Chat input bar rendered at the bottom of the screen.
 * @param {{ onSend: (message: string) => void, isLoading: boolean }} props
 */
export default function ChatInput({ onSend, isLoading }) {
  const [value, setValue] = useState("");

  /**
   * Submits the current input value if it is non-empty and not loading.
   * @param {React.FormEvent} e
   */
  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || isLoading) return;
    onSend(trimmed);
    setValue("");
  }

  /**
   * Submits on Enter (without Shift). Allows Shift+Enter for newlines.
   * @param {React.KeyboardEvent} e
   */
  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-gray-200 bg-white px-4 py-3 flex items-end gap-2"
    >
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Message Claude…"
        disabled={isLoading}
        rows={1}
        className="flex-1 resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-400"
      />
      <button
        type="submit"
        disabled={isLoading || !value.trim()}
        className="shrink-0 px-4 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {isLoading ? "…" : "Send"}
      </button>
    </form>
  );
}
