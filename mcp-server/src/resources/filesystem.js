/**
 * MCP Resources for the sample-files directory.
 * Registers a ResourceTemplate that dynamically lists and reads files
 * in sample-files/ using the MCP Resource protocol.
 *
 * Resources expose data (read-only) to MCP clients.
 * This is distinct from the filesystem tools, which expose actions
 * (readFile, writeFile, deleteFile). Resources are for context injection;
 * tools are for performing operations.
 */

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";

// Resolve the sample-files directory relative to this file's location.
// This file lives at src/resources/filesystem.js, so we go up two levels.
const SAMPLE_FILES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../sample-files"
);

/** MIME type lookup by file extension. */
const MIME_MAP = {
  ".txt": "text/plain",
  ".json": "application/json",
  ".csv": "text/csv",
  ".md": "text/markdown",
  ".js": "application/javascript",
  ".html": "text/html",
  ".css": "text/css",
};

/**
 * Returns the MIME type for a filename based on its extension.
 * Falls back to application/octet-stream for unknown extensions.
 * @param {string} filename
 * @returns {string}
 */
function getMimeType(filename) {
  return MIME_MAP[path.extname(filename)] ?? "application/octet-stream";
}

/**
 * Resolves a filename to an absolute path inside SAMPLE_FILES_DIR.
 * Returns null if the resolved path would escape the directory (path traversal).
 * @param {string} filename
 * @returns {string|null}
 */
function resolveSafePath(filename) {
  const resolved = path.resolve(SAMPLE_FILES_DIR, filename);
  const relative = path.relative(SAMPLE_FILES_DIR, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }
  return resolved;
}

/**
 * Registers MCP Resources for all files in sample-files/.
 * Each file is addressable by the URI file:///{filename} (e.g. file:///notes.txt).
 * The resource list is computed dynamically by reading the directory at request time,
 * so newly created files are automatically discoverable.
 *
 * @param {import("@modelcontextprotocol/sdk/server/mcp.js").McpServer} server
 */
export function registerFilesystemResources(server) {
  server.resource(
    "sample-files",
    new ResourceTemplate("file:///{filename}", {
      /**
       * Lists all files currently in sample-files/ with their URIs and MIME types.
       * Called by the MCP client when it invokes listResources().
       */
      list: async () => {
        const entries = await fs.readdir(SAMPLE_FILES_DIR);
        return {
          resources: entries.map((filename) => ({
            uri: `file:///${filename}`,
            name: filename,
            mimeType: getMimeType(filename),
            description: `File in sample-files: ${filename}`,
          })),
        };
      },
    }),
    /**
     * Reads the content of a single file by its URI.
     * Called by the MCP client when it invokes readResource(uri).
     * @param {URL} uri - The full resource URI (e.g. file:///notes.txt).
     * @param {{ filename: string }} variables - URI template variables extracted from the URI.
     */
    async (uri, { filename }) => {
      const safePath = resolveSafePath(filename);
      if (!safePath) {
        throw new Error(
          `Rejected path traversal attempt for filename: "${filename}"`
        );
      }
      const content = await fs.readFile(safePath, "utf-8");
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: getMimeType(filename),
            text: content,
          },
        ],
      };
    }
  );
}
