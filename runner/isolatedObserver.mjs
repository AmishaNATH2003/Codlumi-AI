// Transport must be backed by an independently isolated execution service.
// This adapter does not itself establish isolation or terminate remote processes.
export function createIsolatedObserver({transport}) {
  if (typeof transport !== "function") throw new Error("Isolated transport required");
  return async function observe({files,entryClass,stdin,signal}) {
    signal?.throwIfAborted();
    const deadline = AbortSignal.timeout(15000);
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
        return transport({files:{...files},entryClass,stdin,signal:combined});
      })]);
      combined.throwIfAborted();
      if (!result || typeof result !== "object" ||
          typeof result.timedOut !== "boolean" ||
          typeof result.compileError !== "boolean" ||
          typeof result.outputLimitExceeded !== "boolean" ||
          !Number.isInteger(result.exitCode) ||
          typeof result.stdout !== "string" || result.stdout.length>8192) throw new Error("Invalid isolated observation");
      return {timedOut:result.timedOut,compileError:result.compileError,outputLimitExceeded:result.outputLimitExceeded,exitCode:result.exitCode,stdout:result.stdout};
    } finally {
      if(abort) combined.removeEventListener("abort",abort);
    }
  };
}
