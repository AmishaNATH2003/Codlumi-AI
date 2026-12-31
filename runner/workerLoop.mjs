import { setTimeout as sleep } from "node:timers/promises";
import { runOneJob } from "./worker.mjs";

// A trusted host supplies the database adapter and isolated executor.
// Shutdown stops new claims and allows the current job to finish.
export async function runWorkerLoop({queue, executor, generatedEnabled = false, consoleEnabled = false, deadlineProfile = "standard", generatedObserve, signal, enabled = false, onEvent = () => {}, wait = sleep}) {
  if (enabled !== true) return;
  if (!signal || typeof executor !== "function") throw new Error("Worker configuration required");
  let failures = 0;
  while (!signal.aborted) {
    let delay = 1000;
    try {
      const result = await runOneJob({queue, executor, generatedEnabled, consoleEnabled, deadlineProfile, generatedObserve, enabled:true});
      failures = 0;
      onEvent({status:result.status});
      delay = result.status === "idle" ? 2000 : 250;
    } catch {
      failures = Math.min(failures + 1, 6);
      delay = Math.min(30000, 1000 * 2 ** failures);
      onEvent({status:"queue_error"});
    }
    if (signal.aborted) break;
    try {
      await wait(delay, undefined, {signal});
    } catch (error) {
      if (!signal.aborted || error.name !== "AbortError") throw error;
    }
  }
}
