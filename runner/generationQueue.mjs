export function createGenerationQueue(db){
 if(typeof db?.query!=="function") throw new Error("Database required");
 return {
  async expire(){await db.query("select codlumi_private.expire_generation()");},
  async claim(){
   const {rows}=await db.query("select * from codlumi_private.claim_generation()");
   if(rows.length>1) throw new Error("Invalid generation claim");
   return rows[0]??null;
  },
  async publish(id,lease,{metadata,artifact,manifest,verification}){
   const {rows}=await db.query("select codlumi_private.publish_generation($1::uuid,$2::uuid,$3::jsonb,$4::jsonb,$5::jsonb,$6::jsonb) as id",[id,lease,...[metadata,artifact,manifest,verification].map(v=>JSON.stringify(v))]);
   if(rows.length!==1) throw new Error("Invalid publication response");
   return rows[0].id;
  },
  async fail(id,lease){
   const {rows}=await db.query("select codlumi_private.fail_generation($1::uuid,$2::uuid) as accepted",[id,lease]);
   return rows.length===1&&rows[0].accepted===true;
  }
 };
}
