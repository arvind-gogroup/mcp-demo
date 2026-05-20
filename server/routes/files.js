/**
 * GET /api/files route.
 * Returns all files registered as MCP resources in the mcp-server's
 * sample-files directory. Uses the MCP Resource protocol (listResources)
 * rather than the filesystem tools — resources are for exposing data,
 * tools are for performing operations.
 */

import { Router } from "express";
import { listResources } from "../mcp/client.js";

const router = Router();

/**
 * @openapi
 * /api/files:
 *   get:
 *     summary: List available MCP resource files
 *     description: >
 *       Returns all files registered as MCP resources in the mcp-server's
 *       sample-files directory, including filename and MIME type.
 *     responses:
 *       200:
 *         description: List of available resource files.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 files:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       filename:
 *                         type: string
 *                         example: notes.txt
 *                       mimeType:
 *                         type: string
 *                         example: text/plain
 *                       uri:
 *                         type: string
 *                         example: file:///notes.txt
 *       500:
 *         description: Could not retrieve file list from MCP server.
 */
router.get("/", async (req, res) => {
  try {
    const { resources } = await listResources();
    const files = resources.map((r) => ({
      filename: r.name,
      mimeType: r.mimeType ?? "application/octet-stream",
      uri: r.uri,
    }));
    res.json({ files });
  } catch (error) {
    console.error("GET /api/files failed:", error);
    res.status(500).json({ error: "Could not retrieve file list" });
  }
});

export default router;
