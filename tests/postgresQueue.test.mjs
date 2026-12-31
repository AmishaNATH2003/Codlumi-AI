import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresQueue } from "../runner/postgresQueue.mjs";
test("claim handles empty queue", async () => {
  const q = createPostgresQueue({query:async()=>({rows:[]})});
  assert.equal(await q.claim(),null);
});
test("claim rejects multiple jobs", async () => {
  const q = createPostgresQueue({query:async()=>({rows:[{},{}]})});
  await assert.rejects(q.claim(),/Invalid claim/);
});
test("finish binds values rather than interpolating SQL", async () => {
  const q = createPostgresQueue({query:async(sql,args)=>{
    assert.match(sql,/\$1::uuid/);
    assert.deepEqual(args,["job","lease",JSON.stringify({error:"'quoted'"})]);
    return {rows:[{accepted:true}]};
  }});
  assert.equal(await q.finish("job","lease",{error:"'quoted'"}),true);
});
test("finish requires explicit boolean acceptance", async () => {
  const q = createPostgresQueue({query:async()=>({rows:[{accepted:"true"}]})});
  assert.equal(await q.finish("job","lease",{}),false);
});
test("database failures propagate", async () => {
  const q = createPostgresQueue({query:async()=>{throw new Error("offline");}});
  await assert.rejects(q.expire(),/offline/);
});
