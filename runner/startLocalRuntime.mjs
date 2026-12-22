import {readFileSync} from "node:fs";
import {createRuntimeHttps,listenLocalRuntime} from "./runtimeHttps.mjs";
import {createRuntimeService} from "./runtimeService.mjs";
import {createLocalConsoleFixtureAdapter} from "./localConsoleFixtureAdapter.mjs";

if(process.env.LOCAL_FIXTURE_RUNTIME_ENABLED!=="1") throw new Error("Local fixture runtime is disabled");
const main="class Main { public static void main(String[] args){System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt()));} }";
const trustedProjects=[
 {"Main.java":main,"Cart.java":"class Cart { static int total(int n){return n*2;} }"},
 {"Main.java":main,"Cart.java":"class Cart { static int total(int n){return 0;} }"},
 {"Main.java":main,"Cart.java":"class Cart { invalid syntax }"}
];
const execute=createLocalConsoleFixtureAdapter({trustedProjects});
const handle=createRuntimeService({token:process.env.LOCAL_RUNTIME_TOKEN,execute,enabled:true});
const server=createRuntimeHttps({
 key:readFileSync(process.env.LOCAL_RUNTIME_TLS_KEY),
 cert:readFileSync(process.env.LOCAL_RUNTIME_TLS_CERT),
 handle
});
const address=await listenLocalRuntime(server,{port:Number(process.env.LOCAL_RUNTIME_PORT??8443)});
console.log("Local fixture runtime listening on https://127.0.0.1:"+address.port+"/execute");
let closing=false;
function shutdown(){
 if(closing)return;
 closing=true;
 server.close();
 server.closeAllConnections();
}
process.on("SIGINT",shutdown);
process.on("SIGTERM",shutdown);
