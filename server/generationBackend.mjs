import {createGeneratedArtifactReader} from "./generatedArtifactReader.mjs";
let poolPromise;
export async function generationBackend(){
 if(!poolPromise) poolPromise=(async()=>{
  const raw=process.env.GENERATION_DATABASE_URL;
  const url=new URL(raw);
  if(!["postgres:","postgresql:"].includes(url.protocol)||decodeURIComponent(url.username)!=="codlumi_generation_api_login"||!url.password||!url.hostname||!url.pathname.slice(1)||url.search||url.hash) throw new Error("Invalid generation database configuration");
  const {Pool}=await import("pg");
  const pool=new Pool({connectionString:raw,ssl:{rejectUnauthorized:true,...(process.env.GENERATION_DATABASE_CA?{ca:process.env.GENERATION_DATABASE_CA}:{})},max:1,connectionTimeoutMillis:5000,statement_timeout:10000,query_timeout:12000,idleTimeoutMillis:10000});
  pool.on("error",()=>console.error("Generation database connection error"));
  try{
   const {rows}=await pool.query("select current_user as role, pg_has_role(current_user,'codlumi_generation_api','USAGE') as allowed, pg_has_role(current_user,'codlumi_artifact_reader','USAGE') as reader");
   if(rows[0]?.role!=="codlumi_generation_api_login"||rows[0]?.allowed!==true||rows[0]?.reader!==true) throw new Error("Unexpected generation database identity");
   return pool;
  }catch(e){await pool.end();throw e;}
 })().catch(e=>{poolPromise=undefined;throw e;});
 const db=await poolPromise;
 return {
  async submit(user,difficulty){const {rows}=await db.query("select codlumi_private.admit_generation($1::uuid,$2::text) as id",[user,difficulty]);return {id:rows[0].id,status:"queued"};},
  async status(user,id){const {rows}=await db.query("select codlumi_private.generation_status($1::uuid,$2::uuid) as job",[user,id]);return rows[0].job;},
  read:createGeneratedArtifactReader(db)
 };
}
