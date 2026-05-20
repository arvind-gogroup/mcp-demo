/**
 * GET /api/prompts route.
 * Returns all MCP prompts registered on the mcp-server, so the frontend can
 * display them in the Prompts tab and drive the /command autocomplete.
 */

import { Router } from "express";
import { listPrompts } from "../mcp/client.js";

const router = Router();

/**
 * @openapi
 * /api/prompts:
 *   get:
 *     summary: List available MCP prompts
 *     description: >
 *       Returns all prompt templates registered on the mcp-server.
 *       Each prompt has a name (used as the /command) and a description.
 *     responses:
 *       200:
 *         description: List of available prompts.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 prompts:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       name:
 *                         type: string
 *                         example: summarise
 *                       description:
 *                         type: string
 *                         example: Summarises any .txt file in plain English
 *       500:
 *         description: Could not retrieve prompt list from MCP server.
 */
router.get("/", async (req, res) => {
  try {
    const { prompts } = await listPrompts();
    res.json({
      prompts: prompts.map((p) => ({
        name: p.name,
        description: p.description ?? "",
      })),
    });
  } catch (error) {
    console.error("GET /api/prompts failed:", error);
    res.status(500).json({ error: "Could not retrieve prompt list" });
  }
});

export default router;
