/**
 * Right-panel component listing all available MCP resource files.
 * Clicking a file calls onFileSelect(filename), which the parent uses
 * to insert @filename into the chat input.
 */

/**
 * Fixed right panel listing files from the MCP server's sample-files directory.
 * @param {{
 *   files: Array<{ filename: string, mimeType: string }>,
 *   onFileSelect: (filename: string) => void
 * }} props
 */
export default function FilesPanel({ files, onFileSelect }) {
  return (
    <aside className="w-60 shrink-0 border-l border-gray-200 bg-white flex flex-col overflow-hidden">
      {/* Panel header */}
      <div className="border-b border-gray-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-700">Files</h2>
      </div>

      {/* File list */}
      <ul className="flex-1 overflow-y-auto py-2">
        {files.length === 0 && (
          <li className="px-4 py-2 text-xs text-gray-400">Loading…</li>
        )}
        {files.map(({ filename, mimeType }) => (
          <li key={filename}>
            <button
              onClick={() => onFileSelect(filename)}
              className="w-full text-left px-4 py-2 hover:bg-gray-50 transition-colors"
            >
              <span className="block text-sm font-medium text-gray-800 truncate">
                {filename}
              </span>
              <span className="block text-xs text-gray-400 truncate">{mimeType}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
