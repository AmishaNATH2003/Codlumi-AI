import { authenticatedFetch } from "../lib/authenticatedFetch.js";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles, Loader2, FileCode2, AlertCircle } from "lucide-react";
import { parseCoachReply } from "../utils/coachReply.js";

// Render a small safe Markdown subset as React text, never raw HTML.
function inline(text) {
  return text.split(/(\x60[^\x60]+\x60|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part,i) => part.startsWith("\x60") && part.endsWith("\x60") && part.length>1 ? <code key={i}>{part.slice(1,-1)}</code> : part.startsWith("**") && part.endsWith("**") && part.length>4 ? <strong key={i}>{part.slice(2,-2)}</strong> : part.startsWith("*") && part.endsWith("*") && part.length>2 ? <em key={i}>{part.slice(1,-1)}</em> : part);
}
function CoachReply({ text }) {
  return (
    <div className="cl-coach-reply">
      {parseCoachReply(text).map((block, index) => {
        if (block.type === "code") return <pre key={index}><code>{block.text}</code></pre>;
        if (block.type === "heading") return <h4 key={index}>{inline(block.text)}</h4>;
        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return <ListTag key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item)}</li>)}</ListTag>;
        }
        return <p key={index}>{inline(block.text)}</p>;
      })}
    </div>
  );
}

const suggestions = [
  "Explain this file",
  "Find the bug",
  "Give me a hint",
  "Check my progress",
];

export default function DebuggingCoach({
  assessmentId,
  files,
  activeFile,
  challengeDescription = "",
}) {
  const [messages, setMessages] = useState([
    {
      role: "coach",
      text: "Ask about a bug, the active file, or your next debugging step.",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const messageList = useRef(null);
  const requestRef = useRef(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  useEffect(() => {
    const log = messageList.current;
    if (!log) return;
    const latest = log.querySelector("[data-last-message]");
    // A long answer should open at its beginning, not jump past the first hint.
    if (!loading && latest?.dataset.role === "coach") {
      log.scrollTop += latest.getBoundingClientRect().top - log.getBoundingClientRect().top - 12;
    } else {
      log.scrollTop = log.scrollHeight;
    }
  }, [messages, loading]);

  const sendMessage = async (text) => {
    const question = text.trim();
    if (!question || question.length > 1000 || requestRef.current) return;

    const controller = new AbortController();
    requestRef.current = controller;
    setMessages(previous => [...previous, { role: "user", text: question }]);
    setInput("");
    setLoading(true);
    setError("");

    try {
      const response = await authenticatedFetch("/api/coach", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assessmentId, message: question, activeFile, files, challengeDescription }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to get an AI response.");
      if (typeof data.reply !== "string" || !data.reply.trim()) throw new Error("The coach returned an empty response.");
      if (!controller.signal.aborted) {
        setMessages(previous => [...previous, { role: "coach", text: data.reply }]);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.message || "Unable to get a response.");
        setInput(previous => previous || question);
      }
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return (
    <section className="cl-coach-panel cl-coach-studio" aria-label="AI debugging coach">
      <div className="cl-coach-header">
        <span className="cl-coach-avatar" aria-hidden="true"><Bot size={19} /></span>
        <div>
          <h3>AI Debugging Coach</h3>
          <p>Context-aware guidance</p>
        </div>
      </div>

      <div className="cl-coach-context">
        <FileCode2 size={15} aria-hidden="true" />
        <span>Current file</span><code title={activeFile}>{activeFile || "No file selected"}</code>
      </div>

      <div ref={messageList} className="cl-coach-messages" role="log" aria-label="Debugging conversation" aria-live="polite" tabIndex={0}>
        {messages.map((message, index) => (
          <div
            key={index}
            className={"cl-coach-message-row cl-coach-row-" + message.role}
            data-role={message.role}
            data-last-message={index === messages.length - 1 ? "" : undefined}
          >
            {message.role === "coach" && <span className="cl-coach-author"><Bot size={13} aria-hidden="true" />Codlumi AI</span>}
            <div className={"cl-coach-message cl-coach-" + message.role}>
              {message.role === "coach" ? <CoachReply text={message.text} /> : message.text}
            </div>
          </div>
        ))}
        {loading && <div role="status" className="cl-coach-thinking"><Loader2 size={15} className="animate-spin" aria-hidden="true" />Analyzing your code…</div>}
      </div>

      <div className="cl-coach-composer">
        {error && <div role="alert" className="cl-coach-error"><AlertCircle size={15} aria-hidden="true" /><span>{error}</span></div>}
        <div className="cl-coach-suggestions">
          {suggestions.map(suggestion => (
            <button key={suggestion} type="button" disabled={loading} onClick={() => sendMessage(suggestion)}>
              <Sparkles size={12} aria-hidden="true" />{suggestion}
            </button>
          ))}
        </div>
        <form onSubmit={event => { event.preventDefault(); sendMessage(input); }}>
          <textarea
            rows={2}
            maxLength={1000}
            value={input}
            onChange={event => setInput(event.target.value)}
            placeholder="Ask about your code..."
            aria-label="Ask the debugging coach"
          />
          <button type="submit" disabled={loading || !input.trim()} aria-label="Send message">
            <Send size={17} aria-hidden="true" />
          </button>
        </form>
        <p className="cl-coach-note">Review AI suggestions before applying them.</p>
      </div>
    </section>
  );
}
