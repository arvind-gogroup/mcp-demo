/**
 * Calculator tools for the MCP server.
 * Exposes basic arithmetic operations to Claude via MCP.
 */

import { z } from "zod";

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
 * Registers all calculator tools on the given MCP server instance.
 * @param {import("@modelcontextprotocol/sdk/server/mcp.js").McpServer} server - The MCP server to register tools on.
 */
export function registerCalculatorTools(server) {
  server.tool(
    "add",
    "Adds two numbers together",
    { a: z.number().describe("First operand"), b: z.number().describe("Second operand") },
    /**
     * Returns the sum of a and b.
     * @param {{ a: number, b: number }} params
     */
    async ({ a, b }) => ok(a + b)
  );

  server.tool(
    "subtract",
    "Subtracts b from a",
    { a: z.number().describe("Value to subtract from"), b: z.number().describe("Value to subtract") },
    /**
     * Returns a minus b.
     * @param {{ a: number, b: number }} params
     */
    async ({ a, b }) => ok(a - b)
  );

  server.tool(
    "multiply",
    "Multiplies two numbers together",
    { a: z.number().describe("First factor"), b: z.number().describe("Second factor") },
    /**
     * Returns the product of a and b.
     * @param {{ a: number, b: number }} params
     */
    async ({ a, b }) => ok(a * b)
  );

  server.tool(
    "divide",
    "Divides a by b. Returns an error if b is zero.",
    { a: z.number().describe("Dividend"), b: z.number().describe("Divisor") },
    /**
     * Returns a divided by b, or an error if b is zero.
     * @param {{ a: number, b: number }} params
     */
    async ({ a, b }) => {
      if (b === 0) {
        return fail("Division by zero is not allowed");
      }
      return ok(a / b);
    }
  );

  server.tool(
    "power",
    "Raises base to the given exponent",
    { base: z.number().describe("The base number"), exponent: z.number().describe("The exponent") },
    /**
     * Returns base raised to the power of exponent.
     * @param {{ base: number, exponent: number }} params
     */
    async ({ base, exponent }) => ok(Math.pow(base, exponent))
  );

  server.tool(
    "squareRoot",
    "Returns the square root of a number. Returns an error if the number is negative.",
    { a: z.number().describe("The number to take the square root of") },
    /**
     * Returns the square root of a, or an error if a is negative.
     * @param {{ a: number }} params
     */
    async ({ a }) => {
      if (a < 0) {
        return fail("Cannot take the square root of a negative number");
      }
      return ok(Math.sqrt(a));
    }
  );
}
