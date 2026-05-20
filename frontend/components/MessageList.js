/**
 * Renders the full conversation as a vertically scrollable list.
 * Each message is rendered as either a UserMessage or ClaudeMessage.
 * Auto-scrolls to the bottom whenever messages change or loading starts.
 * Shows an empty-state prompt when there are no messages.
 */

"use client";

import { useEffect, useRef } from "react";
import UserMessage from "./UserMessage";
import ClaudeMessage from "./ClaudeMessage";

/**
 * Scrollable message list that auto-scrolls to the latest message.
 * @param {{ messages: Array<{ role: string, text: string, toolCallsMade: Array }>, isLoading: boolean }} props
 */
export default function MessageList({ messages, isLoading }) {
  const bottomRef = useRef(null);

  // Scroll to the bottom whenever messages update or Claude starts thinking.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  if (messages.length === 0 && !isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-gray-400">
        Send a message to start a conversation.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
      {messages.map((msg, index) =>
        msg.role === "user" ? (
          <UserMessage key={index} text={msg.text} />
        ) : (
          <ClaudeMessage
            key={index}
            text={msg.text}
            toolCallsMade={msg.toolCallsMade}
            resourcesUsed={msg.resourcesUsed}
            finalPrompt={msg.finalPrompt}
            promptUsed={msg.promptUsed}
          />
        )
      )}

      {/* Loading indicator while Claude is processing */}
      {isLoading && (
        <div className="flex justify-start">
          <div className="rounded-2xl rounded-tl-sm bg-gray-100 px-4 py-2 text-sm text-gray-400 animate-pulse">
            Thinking…
          </div>
        </div>
      )}

      {/* Invisible anchor — scrollIntoView targets this */}
      <div ref={bottomRef} />
    </div>
  );
}
