import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { authenticatedFetch } from "../lib/authenticatedFetch.js";

const labels = { zeroRejected: "Reject zero ID", negativeRejected: "Reject negative ID", existingUser: "Return existing user", missingUser: "Reject missing user" };
const outcomes = { passed: "Passed", failed: "Failed", compile_error: "Compilation error", runtime_error: "Runtime error", timeout: "Timed out" };
const post = (path, body, signal) => authenticatedFetch(path, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
});
export default function ExecutionPanel({ files, disabled, assessmentId = 1, testDescriptions = [] }) {
  const [job, setJob] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState("");
  const controller = useRef(null);
  useEffect(() => () => { controller.current?.abort(); }, []);
  function stopWaiting() {
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
    setMessage("Stopped waiting. The server may still be processing your job.");
  }
  async function run() {
    if (controller.current || disabled) return;
    const request = new AbortController();
    controller.current = request;
    const signal = request.signal;
    setBusy(true);
    setJob(null);
    setMessage("Submitting project...");
    setSnapshot(JSON.stringify(files));
    const deadline = Date.now() + 500000;
    const timeout = setTimeout(() => request.abort(), 500000);
    try {
      const response = await post("/api/submit-execution", { assessmentId, files }, signal);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit execution.");
      if (typeof data.id !== "string" || data.status !== "queued") throw new Error("Invalid execution response.");
      setJob(data);
      setMessage("Queued");
      while (!signal.aborted && Date.now() < deadline) {
        await new Promise(resolve => {
          const done = () => { clearTimeout(timer); signal.removeEventListener("abort", done); resolve(); };
          const timer = setTimeout(done, 5000);
          signal.addEventListener("abort", done, {once:true});
          if (signal.aborted) done();
        });
        if (signal.aborted) break;
        const status = await post("/api/execution-status", { jobId: data.id }, signal);
        const current = await status.json();
        if (!status.ok) throw new Error(current.error || "Unable to retrieve execution status.");
        if (current.id !== data.id || !["queued", "running", "completed", "failed"].includes(current.status)) throw new Error("Invalid execution status.");
        setJob(current);
        setMessage(current.status === "completed" && current.result?.error ? "Execution unavailable" : current.status[0].toUpperCase() + current.status.slice(1));
        if (["completed", "failed"].includes(current.status)) return;
      }
      if (!signal.aborted) setMessage("Status check ended. The server may still be processing your job.");
    } catch (error) {
      if (!signal.aborted) setMessage(error.message || "Execution unavailable.");
    } finally {
      clearTimeout(timeout);
      if (controller.current === request) {
        controller.current = null;
        if (!signal.aborted) setBusy(false);
        else if (Date.now() >= deadline) { setBusy(false); setMessage("Status check timed out. The server may still be processing your job."); }
      }
    }
  }
  const result = job?.result;
  const tests = Array.isArray(result?.tests) ? result.tests : [];
  const compileFailed = tests.some(test => test.status === "compile_error");
  const runtimeFailed = tests.some(test => test.status === "runtime_error");
  const timedOut = tests.some(test => test.status === "timeout");
  const terminal = job?.status === "completed" || job?.status === "failed";
  return (
    <section className="cl-execution-console rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Execution tests</h3>
          <p className="mt-1 text-xs text-slate-500">Java runtime checks, separate from AI review. Availability depends on the execution service.</p>
        </div>
        <button type="button" onClick={run} disabled={busy || disabled} className="cl-button flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-50">
          <Play size={16} aria-hidden="true" />{busy ? "Execution in progress" : "Run Tests"}
        </button>
      </div>
      {busy && <button type="button" onClick={stopWaiting} className="mt-3 text-xs underline">Stop waiting</button>}
      <div className="cl-execution-output mt-4"><div className="cl-execution-output-header"><span>TEST OUTPUT</span><span>{job?.status || "Idle"}</span></div><p role="status" aria-live="polite" className="text-sm">{message || "Run Tests to view verified test outcomes."}</p></div>
      {snapshot && snapshot !== JSON.stringify(files) && <p className="mt-2 text-xs text-amber-500">These results refer to an earlier code snapshot.</p>}
      {job?.status === "failed" && <p className="mt-2 text-sm">Execution did not finish. No test score is available.</p>}
      {job?.status === "completed" && result?.error && <p className="mt-2 text-sm">No verified test outcomes are available.</p>}
      {terminal && tests.length > 0 && <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">{result.passed}/{result.total} passed</p>
          {result.testsExecuted === true && Number.isInteger(result.correctness) && <span className="text-sm font-semibold">Correctness: {result.correctness}%</span>}
        </div>
        {Number.isInteger(result.total) && result.total > 0 && Number.isInteger(result.passed) && <div role="progressbar" aria-label="Tests passed" aria-valuemin={0} aria-valuemax={result.total} aria-valuenow={result.passed} className="mt-2 h-2 overflow-hidden rounded-full bg-slate-500/20"><div className="h-full rounded-full bg-green-500" style={{width: Math.max(0, Math.min(100, 100 * result.passed / result.total)) + "%"}} /></div>}
        {compileFailed && <p className="mt-3 text-sm text-red-500">Compilation failed. Check your Java syntax, imports and class definitions.</p>}
        {runtimeFailed && <p className="mt-3 text-sm text-red-500">The program encountered a runtime error.</p>}
        {timedOut && <p className="mt-3 text-sm text-amber-500">Execution exceeded the allowed time.</p>}
        {!result.testsExecuted && <p className="text-xs text-slate-500">Not all tests executed successfully.</p>}
        <ul className="mt-2 divide-y divide-slate-500/20">
          {tests.map(test => <li key={test.id} className="flex justify-between gap-3 py-3 text-sm"><span>{testDescriptions.find(item => item.id === test.id)?.description || labels[test.id] || "Test"}</span><span className={test.status === "passed" ? "text-green-500" : "text-amber-500"}>{outcomes[test.status] || "Unknown"}</span></li>)}
        </ul>
      </div>}
    </section>
  );
}
