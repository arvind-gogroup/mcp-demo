/**
 * Root layout for the Next.js app.
 * Wraps every page with the HTML shell and imports global styles.
 */

import "./globals.css";

export const metadata = {
  title: "Claude Chat",
  description: "Chat with Claude via MCP tools",
};

/**
 * Root layout component. Renders the HTML and body shells.
 * @param {{ children: React.ReactNode }} props
 */
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
