import { authenticatedFetch } from "../lib/authenticatedFetch.js";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles, Loader2 } from "lucide-react";

// Render a small safe Markdown subset as React text, never raw HTML.
function inline(text) {
  return text.split(/(\x60[^\x60]+\x60|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part,i) => part.startsWith("\x60") && part.endsWith("\x60") && part.length>1 ? <code key={i}>{part.slice(1,-1)}</code> : part.startsWith("**") && part.endsWith("**") && part.length>4 ? <strong key={i}>{part.slice(2,-2)}</strong> : part.startsWith("*") && part.endsWith("*") && part.length>2 ? <em key={i}>{part.slice(1,-1)}</em> : part);
}
function CoachReply({text}) {
  const blocks = [];
  let code = null;
  let list = null;
  for (const line of String(text || "").split(/\r?\n/)) {
    if (line.trim().startsWith("\x60\x60\x60")) {
      if (code !== null) { blocks.push({type:"code",text:code.join("\n")}); code=null; } else {code=[];list=null;}
      continue;
    }
    if (code !== null) {code.push(line);continue;}
    const item = line.match(/^\s*(?:[-*]|\d+\.)\s+(.+)$/);
    if (item) {if (!list) {list=[];blocks.push({type:"list",items:list});} list.push(item[1]);continue;}
    list=null;
    if (!line.trim()) continue;
    const heading=line.match(/^#{1,6}\s+(.+)$/);
    blocks.push({type:heading?"heading":"paragraph",text:heading?heading[1]:line});
  }
  if(code!==null) blocks.push({type:"code",text:code.join("\n")});
  return <div className="cl-coach-reply">{blocks.map((block,i)=>block.type==="code"?<pre key={i}><code>{block.text}</code></pre>:block.type==="list"?<ul key={i}>{block.items.map((item,j)=><li key={j}>{inline(item)}</li>)}</ul>:block.type==="heading"?<h4 key={i}>{inline(block.text)}</h4>:<p key={i}>{inline(block.text)}</p>)}</div>;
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
      text: "Hi! I'm your Codlumi AI Debugging Coach. Ask me about the project you're working on.",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const messageList = useRef(null);
  useEffect(() => { if (messageList.current) messageList.current.scrollTop = messageList.current.scrollHeight; }, [messages, loading]);

  const sendMessage = async (text) => {
    const question = text.trim();

    if (!question || loading) return;

    setMessages((previous) => [
      ...previous,
      { role: "user", text: question },
    ]);

    setInput("");
    setLoading(true);
    setError("");

    try {
      const response = await authenticatedFetch("/api/coach", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          assessmentId,
          message: question,
          activeFile,
          files,
          challengeDescription,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to get an AI response."
        );
      }

      setMessages((previous) => [
        ...previous,
        { role: "coach", text: data.reply },
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="cl-coach-panel overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center gap-3 border-b border-slate-100 bg-indigo-50 p-5">
        <div className="rounded-xl bg-indigo-600 p-2 text-white">
          <Bot size={20} />
        </div>

        <div>
          <h3 className="font-semibold text-slate-900">
            Codlumi AI Debugging Coach
          </h3>
          <p className="text-xs text-slate-500">
            Context-aware debugging guidance
          </p>
        </div>
      </div>

      <div className="cl-coach-context"><span>Current file</span><code>{activeFile || "No file selected"}</code></div>
      <div ref={messageList} className="cl-coach-messages max-h-[480px] space-y-4 overflow-y-auto p-5" role="log" aria-label="Debugging conversation" aria-live="polite">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${
              message.role === "user"
                ? "justify-end"
                : "justify-start"
            }`}
          >
            <div
              className={`cl-coach-message cl-coach-${message.role} max-w-[90%] whitespace-pre-wrap rounded-2xl p-4 text-sm leading-6 ${
                message.role === "user"
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {message.role === "coach" ? <CoachReply text={message.text} /> : message.text}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-indigo-600">
            <Loader2 size={17} className="animate-spin" />
            Codlumi AI is analyzing your code...
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="px-5 text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="cl-coach-composer border-t border-slate-100 p-4">
        <div className="cl-coach-suggestions mb-4 flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              disabled={loading}
              onClick={() => sendMessage(suggestion)}
              className="flex items-center gap-1 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              <Sparkles size={13} />
              {suggestion}
            </button>
          ))}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            sendMessage(input);
          }}
          className="flex gap-2"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask about your code..."
            aria-label="Ask the debugging coach"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500"
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="rounded-xl bg-indigo-600 px-4 py-3 text-white disabled:opacity-50"
            aria-label="Send message"
          >
            <Send size={18} />
          </button>
        </form>
        <p className="cl-coach-note">AI guidance uses your project files. Review suggestions before applying them.</p>
      </div>
    </section>
  );
}
