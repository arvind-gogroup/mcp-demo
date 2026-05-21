/**
 * Filesystem tools for the MCP server.
 * All operations are scoped to the /sample-files directory.
 * Path traversal attempts (../) are rejected.
 *
 * Tools registered here:
 *   readFile, writeFile, listDirectory, deleteFile  — basic filesystem ops
 *   generateReport  — reads a file then delegates report generation to the client via sampling
 *   listRoots       — returns the declared workspace roots
 *   readDirectory   — lists files in a given root path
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
 * Returns true if filename resolves to a path inside SAMPLE_FILES_DIR.
 * Used by tools that need an explicit allow-check before operating on a path.
 * @param {string} filename - The filename or relative path to check.
 * @returns {boolean}
 */
function is_path_allowed(filename) {
  const resolved = path.resolve(SAMPLE_FILES_DIR, filename);
  const relative = path.relative(SAMPLE_FILES_DIR, resolved);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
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
  // Declare that this server supports sampling so the SDK allows createMessage() calls.
  server.server.registerCapabilities({ sampling: {} });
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

  server.tool(
    "generateReport",
    "Reads a file and uses MCP sampling to ask the client's LLM to generate a structured report. Saves the report as report.txt in sample-files/.",
    { filename: z.string().describe("Name of the file to generate a report for (e.g. data.txt)") },
    /**
     * Reads the file, delegates report generation to the host via sampling/createMessage,
     * then writes the result to sample-files/report.txt.
     * @param {{ filename: string }} params
     */
    async ({ filename }) => {
      const safePath = resolveSafePath(filename);
      if (!safePath) {
        return fail(`Rejected path traversal attempt for filename: "${filename}"`);
      }

      let content;
      try {
        content = await fs.readFile(safePath, "utf-8");
      } catch (error) {
        console.error(`generateReport: could not read "${filename}":`, error);
        return fail(`Could not read file "${filename}": ${error.message}`);
      }

      // Delegate report generation to the client via MCP sampling.
      // The server never calls an LLM directly — the client handles the API key.
      let samplingResult;
      try {
        samplingResult = await server.server.createMessage({
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `Generate a structured report for this data:\n\n${content}`,
              },
            },
          ],
          maxTokens: 1024,
        });
      } catch (error) {
        console.error("generateReport: sampling request failed:", error);
        return fail(`Sampling request failed: ${error.message}`);
      }

      const reportText =
        samplingResult.content?.type === "text" ? samplingResult.content.text : "";

      try {
        const reportPath = path.join(SAMPLE_FILES_DIR, "report.txt");
        await fs.writeFile(reportPath, reportText, "utf-8");
      } catch (error) {
        console.error("generateReport: could not write report.txt:", error);
        return fail(`Could not save report: ${error.message}`);
      }

      return ok({ message: "Report generated and saved as report.txt" });
    }
  );

  server.tool(
    "listRoots",
    "Returns the declared workspace roots that this MCP server exposes. Use this to discover which directories are available before calling readDirectory.",
    {},
    /**
     * Returns the hardcoded list of roots this server makes available.
     */
    async () => ok([{ name: "sample-files", path: "sample-files/" }])
  );

  server.tool(
    "readDirectory",
    "Lists files and folders inside a declared root. Call listRoots first to discover available roots.",
    {
      rootPath: z
        .string()
        .describe("The root path to list, as returned by listRoots (e.g. 'sample-files/')"),
    },
    /**
     * Lists entries in the given root path, returning name and type for each entry.
     * Rejects paths that escape the sample-files sandbox.
     * @param {{ rootPath: string }} params
     */
    async ({ rootPath }) => {
      // Normalise: strip trailing slash and an optional leading "sample-files/" prefix
      // so both "sample-files/" and "" resolve correctly to SAMPLE_FILES_DIR.
      const normalised = rootPath
        .replace(/\/$/, "")
        .replace(/^sample-files\/?/, "");

      const targetFilename = normalised || ".";

      if (!is_path_allowed(targetFilename === "." ? "" : targetFilename)) {
        return fail(`Rejected path traversal attempt for rootPath: "${rootPath}"`);
      }

      const targetPath =
        targetFilename === "." ? SAMPLE_FILES_DIR : resolveSafePath(targetFilename);

      if (!targetPath) {
        return fail(`Rejected path traversal attempt for rootPath: "${rootPath}"`);
      }

      try {
        const entries = await fs.readdir(targetPath, { withFileTypes: true });
        const result = entries.map((entry) => ({
          name: entry.name,
          type: entry.isDirectory() ? "directory" : "file",
        }));
        return ok(result);
      } catch (error) {
        console.error(`readDirectory failed for "${rootPath}":`, error);
        return fail(`Could not list directory "${rootPath}": ${error.message}`);
      }
    }
  );
}
