/**
 * POST /api/chat route.
 * Accepts a user message and sessionId, runs the agentic loop,
 * and returns Claude's response and the tool calls made during the turn.
 */

import { Router } from "express";
import { runAgentLoop } from "../agent/loop.js";
import { resolveResources } from "../agent/resources.js";
import { resolvePrompt } from "../agent/prompts.js";

const router = Router();

/**
 * @openapi
 * /api/chat:
 *   post:
 *     summary: Send a message to Claude
 *     description: >
 *       Runs the agentic loop for the given session. Claude may call MCP tools
 *       zero or more times before returning a final text response.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - sessionId
 *               - message
 *             properties:
 *               sessionId:
 *                 type: string
 *                 description: Identifies the conversation. Reuse to maintain history.
 *                 example: "user-abc-123"
 *               message:
 *                 type: string
 *                 description: The user's message to Claude.
 *                 example: "What is the square root of 144?"
 *     responses:
 *       200:
 *         description: Claude's final text response for this turn.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 sessionId:
 *                   type: string
 *                 response:
 *                   type: string
 *                 toolCallsMade:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       tool:
 *                         type: string
 *                       args:
 *                         type: object
 *                       result:
 *                         type: string
 *       400:
 *         description: Missing or invalid sessionId or message.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *       500:
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
router.post("/", async (req, res) => {
  const { sessionId, message } = req.body;

  if (!sessionId || typeof sessionId !== "string") {
    res.status(400).json({ error: "sessionId is required and must be a string" });
    return;
  }
  if (!message || typeof message !== "string") {
    res.status(400).json({ error: "message is required and must be a string" });
    return;
  }

  try {
    // Check for a /command first. If found, the prompt template is expanded
    // and combined with any @file content before being sent to Claude.
    const { finalMessage: promptMessage, promptUsed, resourcesUsed: promptResources } =
      await resolvePrompt(message);

    if (promptMessage !== null) {
      const result = await runAgentLoop(sessionId, promptMessage);
      res.json({
        sessionId,
        ...result,
        promptUsed,
        resourcesUsed: promptResources,
        finalPrompt: promptMessage,
      });
      return;
    }

    // No /command — resolve any @filename mentions into file contents via MCP resources.
    // Claude receives the injected content, never the raw @syntax.
    const { finalMessage, resourcesUsed } = await resolveResources(message);

    const result = await runAgentLoop(sessionId, finalMessage);

    res.json({
      sessionId,
      ...result,
      ...(resourcesUsed.length > 0 && {
        resourcesUsed,
        finalPrompt: finalMessage,
      }),
    });
  } catch (error) {
    console.error(`POST /api/chat failed for session "${sessionId}":`, error);
    res.status(500).json({ error: "Failed to process message" });
  }
});

export default router;
