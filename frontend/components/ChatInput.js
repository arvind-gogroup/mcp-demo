/**
 * Text input and send button fixed at the bottom of the screen.
 * Features:
 *   - @filename autocomplete: typing @ opens a dropdown filtered by the partial filename.
 *   - @mention highlight: @filename.txt renders in blue via an overlay technique.
 *   - insertText(text): exposed via ref so FilesPanel can inject @filename on click.
 *   - Enter submits, Shift+Enter inserts a newline. Arrow keys navigate the dropdown.
 */

"use client";

import { useState, useRef, useImperativeHandle, forwardRef } from "react";

/** Matches @filename at the trailing end of text before the cursor. */
const TRAILING_AT_PATTERN = /@([\w.-]*)$/;

/**
 * Splits text into React nodes, rendering @filename.ext tokens in blue.
 * Used by the overlay div that sits behind the transparent textarea.
 * @param {string} text
 * @returns {Array<React.ReactNode>}
 */
function renderHighlighted(text) {
  // Split keeps the delimiter because of the capturing group.
  const parts = text.split(/(@[\w.-]+)/);
  return parts.map((part, i) => {
    if (/^@[\w.-]+$/.test(part)) {
      return (
        <span key={i} className="text-blue-500">
          {part}
        </span>
      );
    }
    return part || null;
  });
}

/**
 * Detects whether the cursor is immediately after an in-progress @mention.
 * Returns the mention's start position and the partial query typed so far.
 * @param {string} value - Current textarea value.
 * @param {number} selectionStart - Current cursor position.
 * @returns {{ start: number, query: string } | null}
 */
function getActiveMention(value, selectionStart) {
  const textBeforeCursor = value.slice(0, selectionStart);
  const match = textBeforeCursor.match(TRAILING_AT_PATTERN);
  if (!match) return null;
  return {
    start: selectionStart - match[0].length, // index of the @ character
    query: match[1], // text typed after @
  };
}

/**
 * Chat input bar with @mention autocomplete and blue highlight overlay.
 * @param {{
 *   onSend: (message: string) => void,
 *   isLoading: boolean,
 *   files: Array<{ filename: string, mimeType: string }>
 * }} props
 */
const ChatInput = forwardRef(function ChatInput(
  { onSend, isLoading, files = [] },
  ref
) {
  const [value, setValue] = useState("");
  const [activeMention, setActiveMention] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const textareaRef = useRef(null);
  const overlayRef = useRef(null);

  /**
   * Exposes insertText() so parent components (e.g. FilesPanel) can inject @filename.
   * Appends the text at the end of the current value and focuses the textarea.
   */
  useImperativeHandle(ref, () => ({
    /**
     * Appends text to the current input value.
     * @param {string} text - The text to insert (e.g. "@notes.txt").
     */
    insertText(text) {
      setValue((prev) => {
        const needsSpace = prev.length > 0 && !prev.endsWith(" ");
        return (needsSpace ? prev + " " : prev) + text + " ";
      });
      // Defer focus so the state update has been applied first.
      setTimeout(() => textareaRef.current?.focus(), 0);
    },
  }));

  /** Files matching the current @mention query, shown in the dropdown. */
  const dropdownItems = activeMention
    ? files.filter((f) =>
        f.filename.toLowerCase().startsWith(activeMention.query.toLowerCase())
      )
    : [];

  /**
   * Completes the active @mention by replacing the partial text with the chosen filename.
   * @param {string} filename
   */
  function selectFile(filename) {
    if (!activeMention) return;
    const { start, query } = activeMention;
    // Replace "@partial" with "@fullfilename" and leave the rest of the message intact.
    const before = value.slice(0, start);
    const after = value.slice(start + 1 + query.length); // +1 to skip the @ character
    setValue(before + "@" + filename + after);
    setActiveMention(null);
    setSelectedIndex(0);
    textareaRef.current?.focus();
  }

  /**
   * Submits the current value if it is non-empty and not loading.
   * @param {React.FormEvent | null} e
   */
  function handleSubmit(e) {
    if (e) e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || isLoading) return;
    onSend(trimmed);
    setValue("");
    setActiveMention(null);
  }

  /**
   * Updates the textarea value and re-evaluates the @mention autocomplete state.
   * @param {React.ChangeEvent<HTMLTextAreaElement>} e
   */
  function handleChange(e) {
    const newValue = e.target.value;
    setValue(newValue);
    const mention = getActiveMention(newValue, e.target.selectionStart);
    setActiveMention(mention);
    setSelectedIndex(0);
  }

  /**
   * Handles keyboard navigation in the dropdown and form submission.
   * @param {React.KeyboardEvent<HTMLTextAreaElement>} e
   */
  function handleKeyDown(e) {
    // Dropdown navigation takes priority while the dropdown is visible.
    if (activeMention && dropdownItems.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, dropdownItems.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        selectFile(dropdownItems[selectedIndex].filename);
        return;
      }
      if (e.key === "Escape") {
        setActiveMention(null);
        return;
      }
    }

    // Enter submits; Shift+Enter inserts a newline.
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(null);
    }
  }

  /**
   * Keeps the highlight overlay's scroll position in sync with the textarea.
   */
  function handleScroll() {
    if (overlayRef.current && textareaRef.current) {
      overlayRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-gray-200 bg-white px-4 py-3 flex items-end gap-2"
    >
      {/* Wrapper is relative so the overlay and dropdown can be absolutely positioned */}
      <div className="relative flex-1">
        {/* Highlight overlay — mirrors the textarea, renders @mentions in blue.
            pointer-events-none keeps all interaction on the textarea above it. */}
        {!isLoading && (
          <div
            aria-hidden="true"
            ref={overlayRef}
            className="absolute inset-0 pointer-events-none overflow-hidden
                       px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words
                       rounded-lg"
          >
            {renderHighlighted(value)}
          </div>
        )}

        {/* Autocomplete dropdown — floats above the input (bottom-full) */}
        {activeMention && dropdownItems.length > 0 && (
          <ul
            className="absolute bottom-full mb-1 left-0 right-0 z-20
                       rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden"
          >
            {dropdownItems.map((file, index) => (
              <li key={file.filename}>
                <button
                  type="button"
                  onClick={() => selectFile(file.filename)}
                  className={`w-full text-left px-3 py-2 text-sm ${
                    index === selectedIndex
                      ? "bg-blue-50 text-blue-700"
                      : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <span className="text-blue-500">@</span>
                  {file.filename}
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Actual textarea — text is transparent when active so the overlay shows through.
            The caret is kept visible via caretColor. On loading, revert to normal styling. */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          placeholder="Message Claude…"
          disabled={isLoading}
          rows={1}
          style={
            isLoading
              ? undefined
              : { color: "transparent", caretColor: "#111827", backgroundColor: "transparent" }
          }
          className="relative z-10 w-full resize-none rounded-lg border border-gray-300
                     px-3 py-2 text-sm leading-relaxed
                     focus:outline-none focus:ring-2 focus:ring-blue-500
                     disabled:bg-gray-50 disabled:text-gray-400"
        />
      </div>

      <button
        type="submit"
        disabled={isLoading || !value.trim()}
        className="shrink-0 px-4 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium
                   hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {isLoading ? "…" : "Send"}
      </button>
    </form>
  );
});

export default ChatInput;
