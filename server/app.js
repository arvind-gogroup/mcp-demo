/**
 * Express application setup.
 * Configures middleware (cors, json), mounts API routes, and serves
 * Swagger UI at /api-docs. Does not start the HTTP server — that is
 * done in index.js so this module can be imported in tests without
 * binding a port.
 */

import express from "express";
import cors from "cors";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import chatRouter from "./routes/chat.js";
import historyRouter from "./routes/history.js";
import confirmRouter from "./routes/confirm.js";
import filesRouter from "./routes/files.js";
import promptsRouter from "./routes/prompts.js";

const app = express();

// Allow all origins — suitable for local dev and internal services.
// Restrict in production by passing { origin: "https://your-frontend.com" }.
app.use(cors());
app.use(express.json());

// ----- Swagger / OpenAPI -----

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: "3.0.0",
    info: {
      title: "server API",
      version: "1.0.0",
      description: "Agentic chat backend powered by Claude and MCP tools.",
    },
    servers: [{ url: `http://localhost:${process.env.PORT || 3002}` }],
  },
  // Scan route files for @openapi JSDoc annotations.
  apis: ["./routes/chat.js", "./routes/history.js", "./routes/confirm.js", "./routes/files.js", "./routes/prompts.js"],
});

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// ----- Routes -----

app.use("/api/chat", chatRouter);
app.use("/api/history", historyRouter);
app.use("/api/confirm", confirmRouter);
app.use("/api/files", filesRouter);
app.use("/api/prompts", promptsRouter);

export default app;
