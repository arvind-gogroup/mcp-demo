/**
 * POST /api/confirm route.
 * Called by the frontend after the user resolves tool confirmation dialogs.
 * Resumes the paused agentic loop with the user's allow/deny decisions.
 */

import { Router } from "express";
import { resumeAgentLoop } from "../agent/loop.js";

const router = Router();

/**
 * @openapi
 * /api/confirm:
 *   post:
 *     summary: Resume a paused agent loop with user confirmation decisions
 *     description: >
 *       Called after the user responds to tool confirmation dialogs for
 *       writeFile or deleteFile tool calls. Resumes the agentic loop,
 *       executing allowed tools and injecting denial messages for denied ones.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - sessionId
 *               - decisions
 *             properties:
 *               sessionId:
 *                 type: string
 *                 description: Identifies the paused conversation to resume.
 *                 example: "user-abc-123"
 *               decisions:
 *                 type: array
 *                 description: One entry per pending tool confirmation.
 *                 items:
 *                   type: object
 *                   required:
 *                     - toolUseId
 *                     - allowed
 *                   properties:
 *                     toolUseId:
 *                       type: string
 *                     allowed:
 *                       type: boolean
 *     responses:
 *       200:
 *         description: Claude's final text response after resuming.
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
 *         description: Missing or invalid request body.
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
  const { sessionId, decisions } = req.body;

  if (!sessionId || typeof sessionId !== "string") {
    res.status(400).json({ error: "sessionId is required and must be a string" });
    return;
  }
  if (!Array.isArray(decisions)) {
    res.status(400).json({ error: "decisions must be an array" });
    return;
  }

  try {
    const result = await resumeAgentLoop(sessionId, decisions);
    res.json({ sessionId, ...result });
  } catch (error) {
    console.error(`POST /api/confirm failed for session "${sessionId}":`, error);
    res.status(500).json({ error: "Failed to resume agent loop" });
  }
});

export default router;
