/**
 * Tailwind CSS configuration.
 * Content paths cover the app/ and components/ directories so Tailwind
 * can scan JSX files for class names and purge unused styles in production.
 */

/** @type {import('tailwindcss').Config} */
const config = {
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
