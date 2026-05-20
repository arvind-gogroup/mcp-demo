/**
 * Expandable activity rows shown below a Claude response that used /commands or @file references.
 * When a /prompt was used, shows (in order):
 *   1. Prompt: /name ▶  — expands to show prompt name + file argument
 *   2. Resource: filename ▶ — expands to show filename + content preview
 *   3. Final prompt sent to Claude ▶ — expands to show the exact message string
 * Styled to match ToolCallIndicator.js.
 */

"use client";

import { useState } from "react";

/**
 * A single collapsible row with a label and expandable content.
 * @param {{ label: string, children: React.ReactNode }} props
 */
function ExpandableRow({ label, children }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-1 text-xs text-gray-400">
      {/* Toggle row */}
      <button
        onClick={() => setExpanded((prev) => !prev)}
        className="flex items-center gap-1 hover:text-gray-600 transition-colors"
      >
        <span>{label}</span>
        {/* Arrow rotates 90° when expanded */}
        <span
          className={`inline-block transition-transform duration-150 ${
            expanded ? "rotate-90" : ""
          }`}
        >
          ▶
        </span>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="mt-2 rounded border border-gray-200 bg-gray-50 p-2 space-y-1">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * Activity rows for responses that used a /prompt command and/or injected @file content.
 * @param {{
 *   promptUsed?: { name: string, filename: string | null } | null,
 *   resourcesUsed?: Array<{ filename: string, content: string }>,
 *   finalPrompt?: string
 * }} props
 */
export default function ResourceActivity({ promptUsed, resourcesUsed, finalPrompt }) {
  const hasPrompt = promptUsed != null;
  const hasResources = resourcesUsed && resourcesUsed.length > 0;

  if (!hasPrompt && !hasResources) return null;

  return (
    <div className="mt-2 space-y-0.5">
      {/* Prompt row — only shown when a /command was used */}
      {hasPrompt && (
        <ExpandableRow label={`Prompt: /${promptUsed.name}`}>
          <div className="font-mono font-semibold text-purple-600">/{promptUsed.name}</div>
          {promptUsed.filename && (
            <div className="mt-1 text-gray-500">
              File argument: <span className="font-medium">{promptUsed.filename}</span>
            </div>
          )}
        </ExpandableRow>
      )}

      {/* One row per injected file */}
      {hasResources && resourcesUsed.map(({ filename, content }) => (
        <ExpandableRow key={filename} label={`Resource: ${filename}`}>
          <div className="font-mono font-semibold text-gray-700">{filename}</div>
          <pre className="mt-1 whitespace-pre-wrap break-all text-gray-500 leading-relaxed">
            {content}
          </pre>
        </ExpandableRow>
      ))}

      {/* The exact message string that was sent to Claude */}
      {finalPrompt && (
        <ExpandableRow label="Final prompt sent to Claude">
          <pre className="whitespace-pre-wrap break-all text-gray-500 leading-relaxed">
            {finalPrompt}
          </pre>
        </ExpandableRow>
      )}
    </div>
  );
}
