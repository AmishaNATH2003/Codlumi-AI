import { createElement, useEffect, useRef, useState } from "react";
import { Code2, Play, Square } from "lucide-react";
import { normalizeReactTree, validateReactPreview } from "../utils/reactPreview.js";
import { launchReactPreview } from "../utils/reactPreviewSession.js";

function RenderedSnapshot({ snapshot, title }) {
  const { nodes, truncated } = normalizeReactTree(snapshot?.nodes);
  function render(node, index) {
    if (typeof node === "string") return node;
    return createElement(node.tag, { key: index, ...(node.tag === "button" ? { disabled: true, type: "button" } : {}) }, node.children.map(render));
  }
  return (
    <div className="cl-react-preview-snapshot">
      <h4>{title}</h4>
      <div className="cl-react-preview-render" role="region" aria-label={title}>
        {nodes.length ? nodes.map(render) : <p className="text-slate-500">Component rendered no visible content.</p>}
      </div>
      {(truncated || snapshot?.truncated === true) && <p className="mt-2 text-xs text-amber-500">Preview output was truncated.</p>}
    </div>
  );
}

export default function ReactPreview({ source, disabled }) {
  const active = useRef(null);
  const [scenario, setScenario] = useState("success");
  const [view, setView] = useState({ status: "idle", message: "", result: null, snapshot: null, scenario: null });

  useEffect(() => () => {
    if (active.current) {
      clearTimeout(active.current.timer);
      active.current.cleanup?.();
      active.current = null;
    }
  }, []);

  function finish(run, status, message, result = null) {
    if (active.current !== run) return;
    clearTimeout(run.timer);
    run.cleanup?.();
    active.current = null;
    setView({ status, message, result, snapshot: run.source, scenario: run.scenario });
  }

  function start() {
    if (active.current || disabled) return;
    try { validateReactPreview(source, scenario); }
    catch (error) {
      setView({ status: "error", message: error.message, result: null, snapshot: source, scenario });
      return;
    }
    const run = { source, scenario, timer: null, cleanup: null };
    active.current = run;
    setView({ status: "loading", message: "Loading React preview…", result: null, snapshot: source, scenario });
    run.timer = setTimeout(() => finish(run, "error", "React preview initialization timed out."), 15000);
    import("virtual:codlumi-react-preview-worker").then(({ default: bundle }) => {
      if (active.current !== run) return;
      run.cleanup = launchReactPreview({ bundle, source: run.source, scenario: run.scenario, onMessage: (data) => {
        if (active.current !== run) return;
        if (data?.type === "ready") {
          clearTimeout(run.timer);
          setView({ status: "running", message: "Rendering component…", result: null, snapshot: source, scenario });
          run.timer = setTimeout(() => finish(run, "error", "Component exceeded the 5-second preview limit."), 5000);
        } else if (data?.type === "result" && data.result && typeof data.result === "object") {
          const initial = normalizeReactTree(data.result.initial?.nodes);
          const settled = normalizeReactTree(data.result.settled?.nodes);
          initial.truncated ||= data.result.initial?.truncated === true;
          settled.truncated ||= data.result.settled?.truncated === true;
          const requests = Number.isInteger(data.result.requests) ? Math.max(0, Math.min(10, data.result.requests)) : 0;
          finish(run, "complete", "Component rendered with the mock API.", { initial, settled, requests });
        } else if (data?.type === "error") {
          finish(run, "error", String(data.message || "Component preview failed.").slice(0, 500));
        }
      }});
    }).catch(() => finish(run, "error", "Could not load the React preview engine."));
  }

  const busy = view.status === "loading" || view.status === "running";
  return (
    <section className="cl-react-preview rounded-xl border border-slate-200 bg-white p-5" aria-label="React component preview">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold"><Code2 size={18} aria-hidden="true" /> React component preview</h3>
          <p className="mt-1 text-xs text-slate-500">Users.jsx · Simulated GET /api/users</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {busy && <button type="button" className="cl-button flex items-center gap-2" onClick={() => active.current && finish(active.current, "stopped", "Preview stopped.")}><Square size={15} aria-hidden="true" /> Stop</button>}
          <button type="button" className="cl-workspace-primary flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-50" onClick={start} disabled={busy || disabled}><Play size={16} aria-hidden="true" />{busy ? "Rendering…" : "Run React Preview"}</button>
        </div>
      </div>
      <fieldset className="cl-react-preview-scenarios" disabled={busy || disabled}>
        <legend>Mock API response</legend>
        {[
          ["success", "200 · Success"],
          ["http-error", "503 · Server error"],
        ].map(([value, label]) => (
          <label key={value} className={scenario === value ? "is-selected" : ""}>
            <input type="radio" name="react-preview-scenario" value={value} checked={scenario === value} onChange={() => setScenario(value)} />{label}
          </label>
        ))}
      </fieldset>
      <div className="cl-execution-output mt-4">
        <div className="cl-execution-output-header"><span>COMPONENT OUTPUT</span><span>{view.status === "complete" ? "Complete" : busy ? "Running" : "Preview"}</span></div>
        <p role={view.status === "error" ? "alert" : "status"} className={view.status === "error" ? "text-sm text-red-500" : "text-sm"}>{view.message || "Run the preview to compare the component before and after the response."}</p>
        {view.result && <>
          <div className="cl-react-preview-results">
            <RenderedSnapshot snapshot={view.result.initial} title="Before response" />
            <RenderedSnapshot snapshot={view.result.settled} title="After response" />
          </div>
          <p className="mt-3 text-xs text-slate-500">Mock fetch calls: {view.result.requests}</p>
        </>}
      </div>
      {view.snapshot !== null && (view.snapshot !== source || view.scenario !== scenario) && <p className="mt-2 text-xs text-amber-500">This result refers to an earlier component or API scenario.</p>}
      <p className="mt-3 text-xs text-slate-500">Runs the component with React hooks in a disposable browser worker and displays text-only element snapshots. No real API, DOM interaction, styles or verified test score.</p>
    </section>
  );
}
