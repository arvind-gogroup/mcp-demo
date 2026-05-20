/**
 * ToolConfirmationDialog — modal overlay that asks the user to allow or deny
 * a writeFile or deleteFile tool call before it executes.
 *
 * Shown by page.js when the server returns pendingConfirmations. When there
 * are multiple confirmations in one turn, the parent advances the index after
 * each decision and the dialog re-renders with the next item.
 */

/**
 * @param {{ confirmation: { toolUseId: string, toolName: string, args: object }, index: number, total: number, onAllow: () => void, onDeny: () => void }} props
 */
export default function ToolConfirmationDialog({ confirmation, index, total, onAllow, onDeny }) {
  const { toolName, args } = confirmation;
  const filename = args.filename ?? "";
  // Content preview is only relevant for writeFile.
  const contentPreview =
    toolName === "writeFile" && args.content
      ? args.content.slice(0, 200) + (args.content.length > 200 ? "…" : "")
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">Confirm action</h2>
          {total > 1 && (
            <span className="text-xs text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">
              {index + 1} of {total}
            </span>
          )}
        </div>

        {/* Tool badge */}
        <div className="mb-3">
          <span className="inline-block font-mono text-sm bg-amber-100 text-amber-800 rounded px-2 py-0.5">
            {toolName}
          </span>
        </div>

        {/* Filename */}
        <div className="flex items-baseline gap-2 mb-3 text-sm text-gray-700">
          <span className="shrink-0 text-gray-500">File:</span>
          <span className="font-mono break-all">{filename}</span>
        </div>

        {/* Content preview — writeFile only */}
        {contentPreview !== null && (
          <div className="mb-4">
            <p className="text-xs text-gray-500 mb-1">Content preview:</p>
            <pre className="text-xs bg-gray-50 border border-gray-200 rounded p-2 overflow-hidden whitespace-pre-wrap break-words max-h-28">
              {contentPreview}
            </pre>
          </div>
        )}

        {/* Buttons */}
        <div className="flex justify-end gap-2 mt-4">
          <button
            onClick={onDeny}
            className="rounded border border-gray-300 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          >
            Deny
          </button>
          <button
            onClick={onAllow}
            className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white hover:bg-blue-700"
          >
            Allow
          </button>
        </div>
      </div>
    </div>
  );
}
