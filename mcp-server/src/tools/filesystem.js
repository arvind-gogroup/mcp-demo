/**
 * Filesystem tools for the MCP server.
 * All operations are scoped to the /sample-files directory.
 * Path traversal attempts (../) are rejected.
 */

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

// Resolve the sample-files directory relative to this file's location.
// This file lives at src/tools/filesystem.js, so we go up two levels.
const SAMPLE_FILES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../sample-files"
);

/**
 * Resolves a filename to an absolute path inside SAMPLE_FILES_DIR.
 * Returns null if the resolved path would escape the directory (path traversal).
 * @param {string} filename - The filename provided by the caller.
 * @returns {string|null} Absolute safe path, or null on traversal attempt.
 */
function resolveSafePath(filename) {
  const resolved = path.resolve(SAMPLE_FILES_DIR, filename);
  // path.relative returns a string starting with ".." if resolved is outside SAMPLE_FILES_DIR
  const relative = path.relative(SAMPLE_FILES_DIR, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }
  return resolved;
}

/**
 * Wraps a successful result in the MCP tool return shape.
 * @param {unknown} result - The value to return.
 * @returns {{ content: Array }} MCP tool content block.
 */
function ok(result) {
  return { content: [{ type: "text", text: JSON.stringify({ success: true, result }) }] };
}

/**
 * Wraps an error message in the MCP tool return shape.
 * @param {string} error - Human-readable error description.
 * @returns {{ content: Array }} MCP tool content block.
 */
function fail(error) {
  return { content: [{ type: "text", text: JSON.stringify({ success: false, error }) }] };
}

/**
 * Registers all filesystem tools on the given MCP server instance.
 * @param {import("@modelcontextprotocol/sdk/server/mcp.js").McpServer} server - The MCP server to register tools on.
 */
export function registerFilesystemTools(server) {
  server.tool(
    "readFile",
    "Reads the contents of a file in the sample-files directory",
    { filename: z.string().describe("Name of the file to read (e.g. notes.txt)") },
    /**
     * Returns the text content of the requested file.
     * @param {{ filename: string }} params
     */
    async ({ filename }) => {
      const safePath = resolveSafePath(filename);
      if (!safePath) {
        return fail(`Rejected path traversal attempt for filename: "${filename}"`);
      }

      try {
        const content = await fs.readFile(safePath, "utf-8");
        return ok(content);
      } catch (error) {
        console.error(`readFile failed for "${filename}":`, error);
        return fail(`Could not read file "${filename}": ${error.message}`);
      }
    }
  );

  server.tool(
    "writeFile",
    "Writes text content to a file in the sample-files directory. Creates the file if it does not exist.",
    {
      filename: z.string().describe("Name of the file to write (e.g. notes.txt)"),
      content: z.string().describe("Text content to write into the file"),
    },
    /**
     * Writes content to the specified file, overwriting any existing content.
     * @param {{ filename: string, content: string }} params
     */
    async ({ filename, content }) => {
      const safePath = resolveSafePath(filename);
      if (!safePath) {
        return fail(`Rejected path traversal attempt for filename: "${filename}"`);
      }

      try {
        await fs.writeFile(safePath, content, "utf-8");
        return ok(`File "${filename}" written successfully`);
      } catch (error) {
        console.error(`writeFile failed for "${filename}":`, error);
        return fail(`Could not write file "${filename}": ${error.message}`);
      }
    }
  );

  server.tool(
    "listDirectory",
    "Lists all files in the sample-files directory",
    {},
    /**
     * Returns an array of filenames in the sample-files directory.
     */
    async () => {
      try {
        const entries = await fs.readdir(SAMPLE_FILES_DIR);
        return ok(entries);
      } catch (error) {
        console.error("listDirectory failed:", error);
        return fail(`Could not list directory: ${error.message}`);
      }
    }
  );

  server.tool(
    "deleteFile",
    "Deletes a file from the sample-files directory",
    { filename: z.string().describe("Name of the file to delete") },
    /**
     * Deletes the specified file. Returns an error if the file does not exist.
     * @param {{ filename: string }} params
     */
    async ({ filename }) => {
      const safePath = resolveSafePath(filename);
      if (!safePath) {
        return fail(`Rejected path traversal attempt for filename: "${filename}"`);
      }

      try {
        await fs.unlink(safePath);
        return ok(`File "${filename}" deleted successfully`);
      } catch (error) {
        console.error(`deleteFile failed for "${filename}":`, error);
        return fail(`Could not delete file "${filename}": ${error.message}`);
      }
    }
  );
}
