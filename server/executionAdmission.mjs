export function createExecutionAdmission(db) {
  return {
    async submit(userId,files) {
      const {rows}=await db.query("select codlumi_private.admit_execution($1::uuid,$2::jsonb) as id",[userId,JSON.stringify(files)]);
      if(rows.length!==1 || typeof rows[0].id!=="string") throw new Error("Invalid admission response");
      return {id:rows[0].id,status:"queued"};
    },
    async submitGenerated(userId,artifactId,files) {
      const {rows}=await db.query("select codlumi_private.admit_generated_execution($1::uuid,$2::uuid,$3::jsonb) as id",[userId,artifactId,JSON.stringify(files)]);
      if(rows.length!==1 || typeof rows[0].id!=="string") throw new Error("Invalid admission response");
      return {id:rows[0].id,status:"queued"};
    },
    async submitConsole(userId,artifactId,files,stdin) {
      const {rows}=await db.query("select codlumi_private.admit_generated_console($1::uuid,$2::uuid,$3::jsonb,$4::text) as id",[userId,artifactId,JSON.stringify(files),stdin]);
      if(rows.length!==1 || typeof rows[0].id!=="string") throw new Error("Invalid admission response");
      return {id:rows[0].id,status:"queued"};
    },
    async consumePoll(userId) {
      const {rows}=await db.query("select codlumi_private.consume_execution_poll($1::uuid) as allowed",[userId]);
      return rows.length===1 && rows[0].allowed===true;
    },
    async status(userId,jobId) {
      const {rows}=await db.query("select * from codlumi_private.execution_status($1::uuid,$2::uuid)",[userId,jobId]);
      if(rows.length>1) throw new Error("Invalid status response");
      if(!rows.length)return null;
      const {id,status,result,created_at}=rows[0];
      return {id,status,result,created_at};
    }
  };
}
