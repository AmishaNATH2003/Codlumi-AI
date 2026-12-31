import { createExecutionAdmission } from "./executionAdmission.mjs";
let poolPromise;
export async function executionBackend() {
  if (!poolPromise) {
    poolPromise = (async () => {
      const raw=process.env.EXECUTION_DATABASE_URL;
      const url=new URL(raw);
      if (!["postgres:","postgresql:"].includes(url.protocol) || decodeURIComponent(url.username)!=="codlumi_submitter_login" || !url.password || !url.hostname || !url.pathname.slice(1) || url.search || url.hash) throw new Error("Invalid execution database configuration");
      const {Pool}=await import("pg");
      const pool=new Pool({connectionString:raw,ssl:{rejectUnauthorized:true,...(process.env.EXECUTION_DATABASE_CA?{ca:process.env.EXECUTION_DATABASE_CA}:{})},max:1,connectionTimeoutMillis:5000,statement_timeout:10000,query_timeout:12000,idleTimeoutMillis:10000});
      pool.on("error",()=>console.error("Execution database connection error"));
      try {
        const {rows}=await pool.query("select current_user as role, pg_has_role(current_user, 'codlumi_execution_submitter', 'USAGE') as allowed");
        if(rows[0]?.role!=="codlumi_submitter_login" || rows[0]?.allowed!==true) throw new Error("Unexpected database identity");
        return pool;
      } catch(error){await pool.end();throw error;}
    })().catch(error=>{poolPromise=undefined;throw error;});
  }
  return createExecutionAdmission(await poolPromise);
}
