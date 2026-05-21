/**
 * Activity section for tool calls and sampling events made during a Claude response.
 *
 * Renders a summary line ("Claude used N tools") followed by one independently
 * expandable row per entry in toolCallsMade:
 *   - type "tool" (or absent)  → "Tool: <name> ▶"  — expands to show args and result
 *   - type "sampling"          → "Sampling request made by MCP server ▶"
 *                                  — expands to show the prompt and LLM result
 */

"use client";

import { useState } from "react";

/**
 * A single independently collapsible row with a label and expandable content.
 * @param {{ label: string, children: React.ReactNode }} props
 */
function ExpandableRow({ label, children }) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1 hover:text-gray-600 transition-colors"
      >
        <span>{label}</span>
        <span
          className={`inline-block transition-transform duration-150 ${
            open ? "rotate-90" : ""
          }`}
        >
          ▶
        </span>
      </button>

      {open && (
        <div className="mt-1 rounded border border-gray-200 bg-gray-50 p-2 space-y-1">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * Collapsible activity rows for tool calls and sampling events.
 * @param {{ toolCallsMade: Array<{ type?: string, tool?: string, args?: object, result?: string, prompt?: string }> }} props
 */
export default function ToolCallIndicator({ toolCallsMade }) {
  // Count only real tool invocations for the summary line (not sampling events).
  const toolCount = toolCallsMade.filter(
    (entry) => !entry.type || entry.type === "tool"
  ).length;

  return (
    <div className="mt-2 text-xs text-gray-400 space-y-1">
      {/* Non-interactive summary */}
      <div>
        Claude used {toolCount} tool{toolCount !== 1 ? "s" : ""}
      </div>

      {/* One expandable row per entry */}
      {toolCallsMade.map((entry, index) => {
        if (entry.type === "sampling") {
          return (
            <ExpandableRow key={index} label="Sampling request made by MCP server">
              <div className="text-gray-500">
                <span className="font-semibold">Prompt: </span>
                <pre className="whitespace-pre-wrap break-all font-mono text-xs mt-1">
                  {entry.prompt}
                </pre>
              </div>
              <div className="text-gray-500">
                <span className="font-semibold">Result: </span>
                <pre className="whitespace-pre-wrap break-all font-mono text-xs mt-1">
                  {entry.result}
                </pre>
              </div>
            </ExpandableRow>
          );
        }

        // Default: tool call row (type "tool" or absent for backwards compatibility)
        return (
          <ExpandableRow key={index} label={`Tool: ${entry.tool}`}>
            <div className="font-mono font-semibold text-gray-700">{entry.tool}</div>
            <div className="text-gray-500">
              <span className="font-semibold">Args: </span>
              <span className="font-mono break-all">{JSON.stringify(entry.args)}</span>
            </div>
            <div className="text-gray-500">
              <span className="font-semibold">Result: </span>
              <span className="font-mono break-all">{entry.result}</span>
            </div>
          </ExpandableRow>
        );
      })}
    </div>
  );
}
