import {runtimeDeadlines} from "./runtimeDeadlines.mjs";

// Transport must be backed by an independently isolated execution service.
// This adapter does not itself establish isolation or terminate remote processes.
export function createIsolatedObserver({transport, deadlineProfile="standard"}) {
  const limits=runtimeDeadlines(deadlineProfile);
  if (typeof transport !== "function") throw new Error("Isolated transport required");
  return async function observe({files,entryClass,stdin,signal,includeDiagnostics=false}) {
    signal?.throwIfAborted();
    const deadline = AbortSignal.timeout(limits.observerMs);
    const combined = signal ? AbortSignal.any([signal,deadline]) : deadline;
    let abort;
    try {
      const cancelled = new Promise((_,reject)=>{
        abort=()=>reject(combined.reason);
        combined.addEventListener("abort",abort,{once:true});
        if(combined.aborted) abort();
      });
      const result = await Promise.race([cancelled,Promise.resolve().then(()=>{
        combined.throwIfAborted();
        return transport({files:{...files},entryClass,stdin,signal:combined,...(includeDiagnostics?{includeDiagnostics:true}:{})});
      })]);
      combined.throwIfAborted();
      if (!result || typeof result !== "object" ||
          typeof result.timedOut !== "boolean" ||
          typeof result.compileError !== "boolean" ||
          typeof result.outputLimitExceeded !== "boolean" ||
          !Number.isInteger(result.exitCode) ||
          typeof result.stdout !== "string" || result.stdout.length>8192) throw new Error("Invalid isolated observation");
      if (includeDiagnostics && (typeof result.stderr !== "string" || Buffer.byteLength(result.stderr)>8192 || Buffer.byteLength(result.stdout)>8192)) throw new Error("Invalid console observation");
      return {...(includeDiagnostics?{stderr:result.stderr}:{}),timedOut:result.timedOut,compileError:result.compileError,outputLimitExceeded:result.outputLimitExceeded,exitCode:result.exitCode,stdout:result.stdout};
    } finally {
      if(abort) combined.removeEventListener("abort",abort);
    }
  };
}
