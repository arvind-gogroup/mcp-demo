/**
 * MCP Prompt templates for the mcp-server.
 * Registers two prompts that the server can discover via listPrompts() and
 * expand via getPrompt(): /summarise for .txt files and /analyse for .csv files.
 *
 * Each prompt receives a filename argument and returns a fully constructed
 * instruction message. The server combines this with the file's content before
 * sending to Claude — Claude never sees the raw /command syntax.
 */

import { z } from "zod";

/**
 * Registers the summarise and analyse prompt templates on the MCP server.
 * @param {import("@modelcontextprotocol/sdk/server/mcp.js").McpServer} server
 */
export function registerPrompts(server) {
  server.prompt(
    "summarise",
    "Summarises any .txt file in plain English",
    { filename: z.string().describe("The .txt filename to summarise") },
    /**
     * Returns a user message asking Claude to summarise the named file.
     * The server will prepend the file's contents before this message.
     * @param {{ filename: string }} params
     */
    ({ filename }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Please summarise the contents of ${filename} in plain English. Focus on the main points and key takeaways. Be concise and clear.`,
          },
        },
      ],
    })
  );

  server.prompt(
    "analyse",
    "Extracts insights from any .csv file (record count, averages, breakdowns)",
    { filename: z.string().describe("The .csv filename to analyse") },
    /**
     * Returns a user message asking Claude to extract insights from the named CSV.
     * The server will prepend the file's contents before this message.
     * @param {{ filename: string }} params
     */
    ({ filename }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Please analyse the CSV data in ${filename}. Extract key insights including: total record count, column names and their data types, numeric averages and ranges where applicable, and any notable patterns or breakdowns in the data.`,
          },
        },
      ],
    })
  );
}
