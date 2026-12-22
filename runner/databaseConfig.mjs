export function databaseConfig(env = process.env) {
  const raw = env.WORKER_DATABASE_URL;
  if (!raw) throw new Error("Worker database URL required");
  let url;
  try { url = new URL(raw); } catch { throw new Error("Invalid worker database URL"); }
  if (!["postgres:","postgresql:"].includes(url.protocol) || !url.hostname || !url.username || !url.password || !url.pathname.slice(1) || url.search || url.hash) throw new Error("Invalid worker database configuration");
  const user = decodeURIComponent(url.username);
  if (user !== "codlumi_worker_login") throw new Error("Dedicated worker login required");
  return {
    connectionString: raw,
    ssl: { rejectUnauthorized: true, ...(env.WORKER_DATABASE_CA ? {ca:env.WORKER_DATABASE_CA} : {}) },
    max: 1,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    statement_timeout: 10000,
    query_timeout: 12000,
    application_name: "codlumi-private-worker"
  };
}
