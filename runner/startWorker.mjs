import { createIsolatedObserver } from "./isolatedObserver.mjs";
import { databaseConfig } from "./databaseConfig.mjs";
import { createPostgresQueue } from "./postgresQueue.mjs";
import { runWorkerLoop } from "./workerLoop.mjs";

// Host entry point: dependencies must be supplied by trusted deployment code.
export async function startWorker({Pool, executor, generatedTransport, deadlineProfile = "standard", env = process.env, host = process, log = console.log} = {}) {
  if (env.EXECUTION_WORKER_ENABLED !== "true") return {status:"disabled"};
  if (typeof Pool !== "function" || typeof executor !== "function") throw new Error("Trusted worker dependencies required");
  const generatedEnabled = env.GENERATED_EXECUTION_ENABLED === "true";
  const consoleEnabled = generatedEnabled && env.CONSOLE_EXECUTION_ENABLED === "true";
  const generatedObserve = generatedEnabled ? createIsolatedObserver({transport:generatedTransport, deadlineProfile}) : undefined;
  const pool = new Pool(databaseConfig(env));
  const controller = new AbortController();
  const stop = () => controller.abort();
  const poolError = () => log({status:"database_connection_error"});
  pool.on("error", poolError);
  host.once("SIGINT", stop);
  host.once("SIGTERM", stop);
  try {
    const {rows} = await pool.query("select current_user as role, pg_has_role(current_user, 'codlumi_execution_worker', 'USAGE') as worker");
    if (rows.length !== 1 || rows[0].role !== "codlumi_worker_login" || rows[0].worker !== true) throw new Error("Unexpected database identity");
    await runWorkerLoop({queue:createPostgresQueue(pool),executor,generatedEnabled,consoleEnabled,generatedObserve,deadlineProfile,signal:controller.signal,enabled:true,onEvent:log});
    return {status:"stopped"};
  } finally {
    host.removeListener("SIGINT",stop);
    host.removeListener("SIGTERM",stop);
    try { await pool.end(); } finally { pool.removeListener("error",poolError); }
  }
}
