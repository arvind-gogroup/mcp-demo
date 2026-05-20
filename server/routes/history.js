/**
 * Conversation history routes.
 *   GET    /api/history/:sessionId — fetch message history for a session
 *   DELETE /api/history/:sessionId — clear message history for a session
 */

import { Router } from "express";
import { loadHistory, clearHistory } from "../conversation/store.js";

const router = Router();

/**
 * @openapi
 * /api/history/{sessionId}:
 *   get:
 *     summary: Fetch conversation history
 *     description: Returns all messages stored for the given sessionId.
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema:
 *           type: string
 *         description: The session whose history to fetch.
 *     responses:
 *       200:
 *         description: The message array for this session (empty array if none).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 sessionId:
 *                   type: string
 *                 messages:
 *                   type: array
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
router.get("/:sessionId", async (req, res) => {
  const { sessionId } = req.params;

  try {
    const messages = await loadHistory(sessionId);
    res.json({ sessionId, messages });
  } catch (error) {
    console.error(`GET /api/history/${sessionId} failed:`, error);
    res.status(500).json({ error: "Failed to load history" });
  }
});

/**
 * @openapi
 * /api/history/{sessionId}:
 *   delete:
 *     summary: Clear conversation history
 *     description: Removes all messages stored for the given sessionId.
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema:
 *           type: string
 *         description: The session whose history to clear.
 *     responses:
 *       200:
 *         description: History cleared successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 sessionId:
 *                   type: string
 *                 cleared:
 *                   type: boolean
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
router.delete("/:sessionId", async (req, res) => {
  const { sessionId } = req.params;

  try {
    await clearHistory(sessionId);
    res.json({ sessionId, cleared: true });
  } catch (error) {
    console.error(`DELETE /api/history/${sessionId} failed:`, error);
    res.status(500).json({ error: "Failed to clear history" });
  }
});

export default router;
