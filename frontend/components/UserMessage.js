/**
 * Renders a single user message, right-aligned with a blue bubble.
 * Plain text only — no markdown processing needed for user input.
 */

/**
 * A single user message bubble, right-aligned.
 * @param {{ text: string }} props
 */
export default function UserMessage({ text }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-blue-500 px-4 py-2 text-sm text-white whitespace-pre-wrap break-words">
        {text}
      </div>
    </div>
  );
}
