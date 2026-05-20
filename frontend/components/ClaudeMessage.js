/**
 * Renders a single Claude message, left-aligned with a light-gray bubble.
 * Renders basic markdown: bold, inline code, fenced code blocks, bullet lists.
 * If toolCallsMade is non-empty, renders a ToolCallIndicator below the message.
 */

import ToolCallIndicator from "./ToolCallIndicator";
import ResourceActivity from "./ResourceActivity";

// ---------------------------------------------------------------------------
// Minimal markdown renderer — returns React nodes, no external library needed.
// Supported syntax:
//   ```...```      fenced code block (optional language hint on first line)
//   **text**       bold
//   `text`         inline code
//   - text         bullet list item (lines starting with "- " or "* ")
// ---------------------------------------------------------------------------

/**
 * Splits raw text into inline React nodes, applying bold and inline-code markup.
 * @param {string} text - A single line or inline fragment.
 * @param {string} keyPrefix - A unique prefix for React keys.
 * @returns {Array<React.ReactNode>}
 */
function parseInline(text, keyPrefix) {
  // Split on **bold** and `code` tokens, keeping the delimiters.
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${keyPrefix}-b${i}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={`${keyPrefix}-c${i}`}
          className="rounded bg-gray-200 px-1 py-0.5 font-mono text-xs"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

/**
 * Converts a plain-text segment (no fenced code blocks) into React nodes.
 * Groups consecutive bullet lines into a <ul> and wraps other lines in <p>.
 * @param {string} text - The text segment to render.
 * @param {number} baseKey - Starting number for React key generation.
 * @returns {Array<React.ReactNode>}
 */
function parsePlainSegment(text, baseKey) {
  const lines = text.split("\n");
  const nodes = [];
  let bulletBuffer = [];
  let key = baseKey;

  /** Flush any buffered bullet items into a <ul>. */
  function flushBullets() {
    if (bulletBuffer.length === 0) return;
    nodes.push(
      <ul key={key++} className="my-1 list-disc pl-5 space-y-0.5 text-sm">
        {bulletBuffer.map((item, i) => (
          <li key={i}>{parseInline(item, `li-${key}-${i}`)}</li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  }

  for (const line of lines) {
    // Detect bullet items: lines starting with "- " or "* "
    if (/^[-*] /.test(line)) {
      bulletBuffer.push(line.slice(2));
    } else {
      flushBullets();
      if (line.trim()) {
        nodes.push(
          <p key={key++} className="mb-1 text-sm leading-relaxed">
            {parseInline(line, `p-${key}`)}
          </p>
        );
      }
    }
  }
  flushBullets();

  return nodes;
}

/**
 * Parses a full markdown string and returns an array of React nodes.
 * Handles fenced code blocks first, then delegates plain text to parsePlainSegment.
 * @param {string} text - The raw markdown string from Claude.
 * @returns {Array<React.ReactNode>}
 */
function parseMarkdown(text) {
  const nodes = [];
  // Match fenced code blocks: ```optional-lang\n...content...\n```
  const fenceRegex = /```(?:[a-z]*\n)?([\s\S]*?)```/g;
  let cursor = 0;
  let blockIndex = 0;
  let match;

  while ((match = fenceRegex.exec(text)) !== null) {
    // Render any plain text that precedes this code block.
    if (match.index > cursor) {
      const before = text.slice(cursor, match.index);
      nodes.push(...parsePlainSegment(before, blockIndex * 1000));
    }
    nodes.push(
      <pre
        key={`fence-${blockIndex}`}
        className="my-2 overflow-x-auto rounded bg-gray-100 p-3 text-xs font-mono"
      >
        <code>{match[1].trimEnd()}</code>
      </pre>
    );
    cursor = match.index + match[0].length;
    blockIndex++;
  }

  // Render any remaining text after the last code block.
  if (cursor < text.length) {
    nodes.push(...parsePlainSegment(text.slice(cursor), blockIndex * 1000));
  }

  return nodes;
}

// ---------------------------------------------------------------------------

/**
 * A single Claude message bubble with markdown rendering, left-aligned.
 * @param {{
 *   text: string,
 *   toolCallsMade: Array,
 *   resourcesUsed?: Array,
 *   finalPrompt?: string,
 *   promptUsed?: { name: string, filename: string | null } | null
 * }} props
 */
export default function ClaudeMessage({ text, toolCallsMade, resourcesUsed, finalPrompt, promptUsed }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-gray-100 px-4 py-2">
        {/* Rendered markdown content */}
        <div className="text-gray-900">{parseMarkdown(text)}</div>

        {/* Tool call disclosure — only rendered if tools were actually called */}
        {toolCallsMade && toolCallsMade.length > 0 && (
          <ToolCallIndicator toolCallsMade={toolCallsMade} />
        )}

        {/* Activity rows — rendered when a /prompt was used or @mentions were injected */}
        <ResourceActivity
          promptUsed={promptUsed}
          resourcesUsed={resourcesUsed}
          finalPrompt={finalPrompt}
        />
      </div>
    </div>
  );
}
