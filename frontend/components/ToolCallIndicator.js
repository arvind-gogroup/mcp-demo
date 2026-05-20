/**
 * Shows a collapsed "Claude used N tools ▶" row.
 * On click, expands to show each tool call: name, args (JSON), and result.
 */

"use client";

import { useState } from "react";

/**
 * Collapsible indicator for tool calls made during a Claude response.
 * @param {{ toolCallsMade: Array<{ tool: string, args: object, result: string }> }} props
 */
export default function ToolCallIndicator({ toolCallsMade }) {
  const [expanded, setExpanded] = useState(false);
  const count = toolCallsMade.length;

  return (
    <div className="mt-2 text-xs text-gray-400">
      {/* Toggle row */}
      <button
        onClick={() => setExpanded((prev) => !prev)}
        className="flex items-center gap-1 hover:text-gray-600 transition-colors"
      >
        <span>
          Claude used {count} tool{count !== 1 ? "s" : ""}
        </span>
        {/* Rotate the arrow when expanded */}
        <span
          className={`inline-block transition-transform duration-150 ${
            expanded ? "rotate-90" : ""
          }`}
        >
          ▶
        </span>
      </button>

      {/* Expanded detail rows */}
      {expanded && (
        <div className="mt-2 space-y-2">
          {toolCallsMade.map((call, index) => (
            <div
              key={index}
              className="rounded border border-gray-200 bg-gray-50 p-2 space-y-1"
            >
              {/* Tool name */}
              <div className="font-mono font-semibold text-gray-700">
                {call.tool}
              </div>
              {/* Arguments */}
              <div className="text-gray-500">
                <span className="font-semibold">Args: </span>
                <span className="font-mono break-all">
                  {JSON.stringify(call.args)}
                </span>
              </div>
              {/* Result */}
              <div className="text-gray-500">
                <span className="font-semibold">Result: </span>
                <span className="font-mono break-all">{call.result}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
