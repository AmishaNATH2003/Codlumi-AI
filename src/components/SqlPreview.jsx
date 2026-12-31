import { useEffect, useRef, useState } from "react";
import { Database, Play, Square } from "lucide-react";
import { validatePreviewQuery } from "../utils/sqlPreview.js";

export default function SqlPreview({ query, disabled }) {
  const active = useRef(null);
  const [view, setView] = useState({ status: "idle", message: "", result: null, snapshot: null });

  useEffect(() => () => {
    if (active.current) {
      clearTimeout(active.current.timer);
      active.current.worker.terminate();
      active.current = null;
    }
  }, []);

  function stop() {
    const run = active.current;
    if (!run) return;
    finish(run, "stopped", "Query stopped.");
  }

  function finish(run, status, message, result = null) {
    if (active.current !== run) return;
    clearTimeout(run.timer);
    run.worker.terminate();
    active.current = null;
    setView({ status, message, result, snapshot: run.snapshot });
  }

  function start() {
    if (active.current || disabled) return;
    try {
      validatePreviewQuery(query);
    } catch (error) {
      setView({ status: "error", message: error.message, result: null, snapshot: query });
      return;
    }
    let worker;
    try {
      worker = new Worker(new URL("../workers/sqlPreviewWorker.js", import.meta.url), { type: "module" });
    } catch {
      setView({ status: "error", message: "Could not start the SQL preview worker.", result: null, snapshot: query });
      return;
    }
    const run = { worker, snapshot: query, timer: null };
    active.current = run;
    setView({ status: "loading", message: "Loading SQL engine…", result: null, snapshot: query });
    run.timer = setTimeout(() => finish(run, "error", "SQL engine startup timed out."), 15000);
    worker.onerror = () => finish(run, "error", "SQL preview worker failed to start or stopped unexpectedly.");
    worker.onmessageerror = () => finish(run, "error", "Could not read the query result.");
    worker.onmessage = ({ data }) => {
      if (active.current !== run) return;
      if (data.type === "ready") {
        clearTimeout(run.timer);
        setView({ status: "running", message: "Running query…", result: null, snapshot: query });
        run.timer = setTimeout(() => finish(run, "error", "Query exceeded the 3-second time limit."), 3000);
        worker.postMessage({ query: run.snapshot });
      } else if (data.type === "result") {
        finish(run, "complete", `${data.result.rows.length} row(s) returned.`, data.result);
      } else if (data.type === "error") {
        finish(run, "error", data.message);
      }
    };
  }

  const busy = view.status === "loading" || view.status === "running";
  return (
    <section className="cl-sql-preview rounded-xl border border-slate-200 bg-white p-5" aria-label="SQL query preview">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold"><Database size={18} aria-hidden="true" /> SQL query preview</h3>
          <p className="mt-1 text-xs text-slate-500">SQLite · report.sql · Read-only sample database</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {busy && <button type="button" onClick={stop} className="cl-button flex items-center gap-2"><Square size={15} aria-hidden="true" /> Stop</button>}
          <button type="button" onClick={start} disabled={busy || disabled} className="cl-workspace-primary flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-50">
            <Play size={16} aria-hidden="true" />{busy ? "Running SQL…" : "Run SQL"}
          </button>
        </div>
      </div>
      <div className="cl-execution-output mt-4">
        <div className="cl-execution-output-header"><span>QUERY RESULT</span><span>{view.status === "complete" ? "Complete" : busy ? "Running" : "Preview"}</span></div>
        <p role={view.status === "error" ? "alert" : "status"} className={view.status === "error" ? "text-sm text-red-500" : "text-sm"}>{view.message || "Run your query to view the returned rows."}</p>
        {view.result && <>
          <div className="cl-sql-table-wrap" tabIndex={0} role="region" aria-label="Query result rows">
            <table className="cl-sql-table" aria-label="SQL results">
              <thead><tr>{view.result.columns.map((column, index) => <th key={index} scope="col">{column}</th>)}</tr></thead>
              <tbody>{view.result.rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell === null ? <em>NULL</em> : cell}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {!view.result.rows.length && <p className="mt-2 text-xs text-slate-500">The query returned no matching records.</p>}
          {view.result.truncated && <p className="mt-2 text-xs text-amber-500">Results were truncated to the preview limits.</p>}
        </>}
      </div>
      {view.snapshot !== null && view.snapshot !== query && <p className="mt-2 text-xs text-amber-500">This result refers to an earlier query.</p>}
      <p className="mt-3 text-xs text-slate-500">Uses the original sample schema and data, not edits to fixture files or your live database. SQLite syntax can differ from PostgreSQL. This local preview is not a verified assessment test and does not change your score.</p>
    </section>
  );
}
