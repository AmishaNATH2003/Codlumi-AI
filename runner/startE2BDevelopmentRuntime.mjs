import {readFileSync} from "node:fs";
import {Sandbox} from "e2b";
import {createRuntimeHttps,listenLocalRuntime} from "./runtimeHttps.mjs";
import {createRuntimeService} from "./runtimeService.mjs";
import {createE2BConsoleAdapter} from "./e2bConsoleAdapter.mjs";
import {createLocalSandboxBudget} from "./localSandboxBudget.mjs";

if(process.env.E2B_DEVELOPMENT_RUNTIME_ENABLED!=="1" || !process.env.E2B_API_KEY)throw new Error("Development runtime disabled");
const maxSessions=Number(process.env.E2B_TOTAL_SESSIONS??0);
const dailySessions=Number(process.env.E2B_DAILY_SESSIONS??0);
const reserve=createLocalSandboxBudget({directory:process.env.E2B_BUDGET_DIRECTORY,maxSessions,dailySessions});
const execute=createE2BConsoleAdapter({
 createSandbox:(id,options)=>Sandbox.create(id,options),
 templateId:process.env.E2B_JAVA_TEMPLATE_ID,
 enabled:true,maxSessions,reserve
});
const handle=createRuntimeService({token:process.env.LOCAL_RUNTIME_TOKEN,execute,enabled:true,deadlineProfile:"e2b-development"});
const server=createRuntimeHttps({key:readFileSync(process.env.LOCAL_RUNTIME_TLS_KEY),cert:readFileSync(process.env.LOCAL_RUNTIME_TLS_CERT),handle,deadlineProfile:"e2b-development"});
const address=await listenLocalRuntime(server,{port:Number(process.env.LOCAL_RUNTIME_PORT??8443)});
console.log("Development Java runtime listening on https://127.0.0.1:"+address.port+"/execute");
let closing=false;
function shutdown(){
 if(closing)return;
 closing=true;
 server.close();
 server.closeAllConnections();
}
process.on("SIGINT",shutdown);
process.on("SIGTERM",shutdown);
