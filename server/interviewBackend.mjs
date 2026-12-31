import { createInterviewRepository } from './interviewRepository.mjs';

export function interviewDatabaseConfig(env = process.env) {
  const url = new URL(env.INTERVIEW_DATABASE_URL || '');
  if (!['postgres:','postgresql:'].includes(url.protocol) ||
      url.username !== 'codlumi_interview_api_login' || !url.password ||
      !url.hostname || url.pathname.length < 2 || url.search || url.hash) {
    throw new Error('Invalid interview database configuration');
  }
  return {
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: true, ...(env.INTERVIEW_DATABASE_CA ? {ca:env.INTERVIEW_DATABASE_CA} : {}) },
    max: 1, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000,
    statement_timeout: 5000, query_timeout: 6000
  };
}
let pending;
export async function getInterviewBackend() {
  if (process.env.SERVER_INTERVIEWS_ENABLED !== 'true') throw new Error('Server interviews disabled');
  if (!pending) {
    pending = (async () => {
      const config = interviewDatabaseConfig();
      const { Pool } = await import('pg');
      const pool = new Pool(config);
      pool.on('error', () => console.error('[Codlumi interview] idle database connection failed'));
      try {
        const result = await pool.query("select current_user = 'codlumi_interview_api_login' and pg_has_role(current_user,'codlumi_interview_api','USAGE') as allowed");
        if (result.rows[0]?.allowed !== true) throw new Error('Invalid interview database role');
        return createInterviewRepository(pool);
      } catch (error) {
        await pool.end();
        throw error;
      }
    })().catch(error => { pending = undefined; throw error; });
  }
  return pending;
}
