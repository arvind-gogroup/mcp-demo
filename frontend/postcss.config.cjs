/**
 * PostCSS configuration used by Next.js to process Tailwind CSS.
 * Uses .cjs extension so Node.js treats this as CommonJS regardless of
 * the "type": "module" setting in package.json. Next.js requires() this file
 * internally, so it must export a plain object with a plugins key.
 */

module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
