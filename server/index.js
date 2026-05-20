/**
 * Entry point for the server service.
 * Initialises the MCP client connection, then starts the Express HTTP server.
 * The MCP client must be connected before any requests are handled because
 * the agentic loop fetches the tool list from the cache populated at connect time.
 */

import "dotenv/config";
import app from "./app.js";
import { connectMCPClient } from "./mcp/client.js";

const PORT = parseInt(process.env.PORT || "3002", 10);

try {
  // Connect to mcp-server first — this populates the tool cache used by the loop.
  await connectMCPClient();

  app.listen(PORT, () => {
    console.log(`server running on port ${PORT}`);
    console.log(`  Chat endpoint : http://localhost:${PORT}/api/chat`);
    console.log(`  API docs      : http://localhost:${PORT}/api-docs`);
  });
} catch (error) {
  console.error("Failed to start server:", error);
  process.exit(1);
}
