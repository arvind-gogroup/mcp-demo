/**
 * Entry point for the mcp-server.
 *
 * Reads MCP_TRANSPORT from the environment and starts the appropriate transport:
 *   - "stdio"  — communicates via stdin/stdout; used when the server service
 *                spawns this process as a child.
 *   - "sse"    — starts an Express HTTP server with an /sse endpoint; used
 *                when mcp-server runs as an independent network service.
 *
 * All tools (calculator, filesystem) are registered on a single McpServer
 * instance before the transport is started.
 */

import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import express from "express";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import { registerCalculatorTools } from "./tools/calculator.js";
import { registerFilesystemTools } from "./tools/filesystem.js";
import { registerFilesystemResources } from "./resources/filesystem.js";
import { registerPrompts } from "./prompts/templates.js";

const MCP_TRANSPORT = process.env.MCP_TRANSPORT || "stdio";
const MCP_SERVER_PORT = parseInt(process.env.MCP_SERVER_PORT || "3001", 10);

// ----- MCP server setup -----

const mcpServer = new McpServer({
  name: "mcp-server",
  version: "1.0.0",
});

registerCalculatorTools(mcpServer);
registerFilesystemTools(mcpServer);
registerFilesystemResources(mcpServer);
registerPrompts(mcpServer);

// ----- Transport selection -----

if (MCP_TRANSPORT === "stdio") {
  await startStdio(mcpServer);
} else if (MCP_TRANSPORT === "sse") {
  await startSse(mcpServer, MCP_SERVER_PORT);
} else {
  console.error(`Unknown MCP_TRANSPORT value: "${MCP_TRANSPORT}". Expected "stdio" or "sse".`);
  process.exit(1);
}

// ----- Transport implementations -----

/**
 * Connects the MCP server to a stdio transport.
 * The process communicates over stdin/stdout with the parent process.
 * @param {McpServer} server - The configured MCP server instance.
 * @returns {Promise<void>}
 */
async function startStdio(server) {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // No console.log here — stdout is reserved for MCP protocol messages in stdio mode.
}

/**
 * Starts an Express HTTP server and connects the MCP server via SSE transport.
 * Exposes:
 *   GET  /sse       — SSE stream for server-to-client MCP messages
 *   POST /messages  — client-to-server MCP messages
 *   GET  /health    — health check
 *   GET  /api-docs  — Swagger UI
 * @param {McpServer} server - The configured MCP server instance.
 * @param {number} port - The port to listen on.
 * @returns {Promise<void>}
 */
async function startSse(server, port) {
  const app = express();

  // Do NOT add express.json() here. The MCP SDK's handlePostMessage reads
  // the raw request body itself via getRawBody(req). If express.json() runs
  // first it consumes the stream, leaving getRawBody with nothing to read.

  // Map of sessionId → SSEServerTransport for routing POST messages
  // to the correct open SSE connection.
  const activeTransports = {};

  // ----- Swagger / OpenAPI -----

  const swaggerSpec = swaggerJsdoc({
    definition: {
      openapi: "3.0.0",
      info: {
        title: "mcp-server API",
        version: "1.0.0",
        description: "HTTP endpoints exposed by the mcp-server when running in SSE mode.",
      },
    },
    // swagger-jsdoc scans this file for @openapi JSDoc annotations.
    apis: ["./src/index.js"],
  });

  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // ----- Health check -----

  /**
   * @openapi
   * /health:
   *   get:
   *     summary: Health check
   *     description: Returns 200 when the server is running and ready to accept connections.
   *     responses:
   *       200:
   *         description: Server is running
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 status:
   *                   type: string
   *                   example: ok
   */
  app.get("/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // ----- SSE endpoint -----

  /**
   * @openapi
   * /sse:
   *   get:
   *     summary: MCP SSE endpoint
   *     description: >
   *       Clients connect here to open a Server-Sent Events stream.
   *       The MCP server sends messages down this stream.
   *       Each connection gets a unique sessionId used to route POST /messages back to it.
   *     responses:
   *       200:
   *         description: SSE stream opened successfully
   */
  app.get("/sse", async (req, res) => {
    const sseTransport = new SSEServerTransport("/messages", res);
    activeTransports[sseTransport.sessionId] = sseTransport;

    // Clean up when the client disconnects.
    sseTransport.onclose = () => {
      delete activeTransports[sseTransport.sessionId];
    };

    try {
      await server.connect(sseTransport);
    } catch (error) {
      console.error("Failed to connect SSE transport:", error);
      delete activeTransports[sseTransport.sessionId];
    }
  });

  // ----- Client-to-server messages -----

  app.post("/messages", async (req, res) => {
    const sessionId = req.query.sessionId;
    const sseTransport = activeTransports[sessionId];

    if (!sseTransport) {
      res.status(400).json({ error: `No active SSE session for sessionId: "${sessionId}"` });
      return;
    }

    try {
      await sseTransport.handlePostMessage(req, res);
    } catch (error) {
      console.error(`Error handling MCP message for session "${sessionId}":`, error);
      res.status(500).json({ error: "Failed to handle MCP message" });
    }
  });

  // ----- Start listening -----

  app.listen(port, () => {
    console.log(`mcp-server running in SSE mode on port ${port}`);
    console.log(`  SSE endpoint : http://localhost:${port}/sse`);
    console.log(`  Health check : http://localhost:${port}/health`);
    console.log(`  API docs     : http://localhost:${port}/api-docs`);
  });
}
