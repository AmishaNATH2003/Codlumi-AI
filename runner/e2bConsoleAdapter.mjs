// Development adapter: explicitly bounded sessions, no public execution.
export function createE2BConsoleAdapter({createSandbox, templateId, enabled=false, maxSessions=0,reserve=async()=>{}}={}){
  if(typeof reserve!=="function" || typeof createSandbox!=="function" || !/^[a-zA-Z0-9_-]{1,100}$/.test(templateId??"") || !Number.isSafeInteger(maxSessions) || maxSessions<0) throw new Error("Invalid sandbox configuration");
  let sessions=0, busy=false, quarantined=false;
  return async function execute({files,entryClass,stdin,signal,includeDiagnostics=false}={}){
    if(!enabled || busy || quarantined || sessions>=maxSessions) throw new Error("Sandbox unavailable");
    signal?.throwIfAborted();
    const names=Object.keys(files??{});
    if(!/^[A-Z][A-Za-z0-9_]{0,79}$/.test(entryClass??"") || names.length<2 || names.length>3 || !names.includes(entryClass+".java") || names.some(n=>!/^[A-Z][A-Za-z0-9_]{0,79}\.java$/.test(n)||typeof files[n]!=="string"||files[n].length>12000) || typeof stdin!=="string" || stdin.length>4096) throw new Error("Invalid project");
    busy=true;
    sessions++;
    let sandbox;
    let closing;
    const close=()=>closing??=(async()=>{if(sandbox) await sandbox.kill();})();
    const abort=()=>{if(sandbox) void close().catch(()=>{quarantined=true;});};
    signal?.addEventListener("abort",abort,{once:true});
    try{
      await reserve();
      signal?.throwIfAborted();
      sandbox=await createSandbox(templateId,{timeoutMs:30000,requestTimeoutMs:30000,retries:0,allowInternetAccess:false,network:{allowPublicTraffic:false}});
      signal?.throwIfAborted();
      for(const name of names) await sandbox.files.write("/tmp/"+name,files[name]);
      await sandbox.files.write("/tmp/codlumi-input",stdin);
      signal?.throwIfAborted();
      // Redirect untrusted output to files, then read only a bounded prefix.
      // Guest disk consumption remains bounded by the provider's sandbox limit.
      const run=async(command)=>{
        try{return await sandbox.commands.run(command,{timeoutMs:5000});}
        catch(error){if(Number.isInteger(error?.result?.exitCode))return error.result;throw error;}
      };
      const compile=await run("cd /tmp && /opt/java/openjdk/bin/javac -proc:none "+names.join(" ")+" >/tmp/codlumi-compile-out 2>&1");
      signal?.throwIfAborted();
      const readOutput=async(path)=>{
        const output=await run("head -c 8193 "+path);
        if(output.exitCode!==0)throw new Error("Output unavailable");
        signal?.throwIfAborted();
        const raw=output.stdout??"";
        if(typeof raw!=="string")throw new Error("Invalid output");
        const bytes=Buffer.from(raw,"utf8");
        const value=new TextDecoder().decode(bytes.subarray(0,8192),{stream:true});
        return {value,truncated:bytes.length>8192};
      };
      if(compile.exitCode!==0){
        const diagnostics=includeDiagnostics?await readOutput("/tmp/codlumi-compile-out"):null;
        return {stdout:"",...(diagnostics?{stderr:diagnostics.value}:{}),exitCode:compile.exitCode,timedOut:false,compileError:true,outputLimitExceeded:diagnostics?.truncated??false};
      }
      const result=await run("cd /tmp && timeout -k 1s 3s /opt/java/openjdk/bin/java -Xmx128m "+entryClass+" </tmp/codlumi-input >/tmp/codlumi-out 2>/tmp/codlumi-err");
      signal?.throwIfAborted();
      const output=await readOutput("/tmp/codlumi-out");
      const diagnostics=includeDiagnostics?await readOutput("/tmp/codlumi-err"):null;
      return {stdout:output.value,...(diagnostics?{stderr:diagnostics.value}:{}),exitCode:result.exitCode,timedOut:[124,137].includes(result.exitCode),compileError:false,outputLimitExceeded:output.truncated||(diagnostics?.truncated??false)};
    }catch(error){
      if(!sandbox)quarantined=true;
      throw error;
    }finally{
      signal?.removeEventListener("abort",abort);
      try{if(sandbox)await close();}
      catch{quarantined=true;throw new Error("Sandbox cleanup failed");}
      finally{busy=false;}
    }
  };
}
