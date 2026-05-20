/**
 * Right-panel component with two tabs: Files and Prompts.
 * Files tab: lists all available MCP resource files; clicking inserts @filename.
 * Prompts tab: lists available MCP prompts; clicking inserts /promptname.
 */

"use client";

import { useState } from "react";

/**
 * Tabbed right panel listing files and prompts from the MCP server.
 * @param {{
 *   files: Array<{ filename: string, mimeType: string }>,
 *   onFileSelect: (filename: string) => void,
 *   prompts: Array<{ name: string, description: string }>,
 *   onPromptSelect: (name: string) => void
 * }} props
 */
export default function FilesPanel({ files, onFileSelect, prompts = [], onPromptSelect }) {
  const [activeTab, setActiveTab] = useState("files");

  return (
    <aside className="w-60 shrink-0 border-l border-gray-200 bg-white flex flex-col overflow-hidden">
      {/* Tab row */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setActiveTab("files")}
          className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
            activeTab === "files"
              ? "border-b-2 border-blue-500 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          Files
        </button>
        <button
          onClick={() => setActiveTab("prompts")}
          className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
            activeTab === "prompts"
              ? "border-b-2 border-blue-500 text-blue-600"
              : "text-gray-500 hover:text-gray-700"
          }`}
        >
          Prompts
        </button>
      </div>

      {/* Files tab */}
      {activeTab === "files" && (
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
      )}

      {/* Prompts tab */}
      {activeTab === "prompts" && (
        <ul className="flex-1 overflow-y-auto py-2">
          {prompts.length === 0 && (
            <li className="px-4 py-2 text-xs text-gray-400">Loading…</li>
          )}
          {prompts.map(({ name, description }) => (
            <li key={name}>
              <button
                onClick={() => onPromptSelect(name)}
                className="w-full text-left px-4 py-2 hover:bg-gray-50 transition-colors"
              >
                <span className="block text-sm font-medium text-purple-600 truncate">
                  /{name}
                </span>
                <span className="block text-xs text-gray-400 truncate">{description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
