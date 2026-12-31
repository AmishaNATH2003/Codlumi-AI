import { readFile } from "node:fs/promises";
import { request } from "node:https";
import { Readable } from "node:stream";
import { createRuntimeHttps, listenLocalRuntime } from "./runtimeHttps.mjs";
import { createRuntimeTransport } from "./runtimeTransport.mjs";
import { fixtureFailure } from "./consoleFixtureDiagnostics.mjs";

// A one-process, loopback-only HTTPS test transport. Trust only the supplied
// certificate, not an insecure global TLS override. No listener is public.
export async function createConsoleFixtureHttpsTransport({ token, handle, keyPath, certPath, report = () => {}, deadlineProfile = "standard" }) {
  if (!keyPath || !certPath) throw new Error("Local TLS key and certificate required");
  const [key, cert] = await Promise.all([readFile(keyPath), readFile(certPath)]);
  const server = createRuntimeHttps({ key, cert, handle, deadlineProfile });
  const address = await listenLocalRuntime(server, { port: 0 });
  const endpoint = "https://127.0.0.1:" + address.port + "/execute";
  report("https-listener-ready");
  const fetchImpl = (url, options) => new Promise((resolve, reject) => {
    report("https-request-start");
    const req = request(url, {
      method: options.method, headers: options.headers, ca: cert,
      rejectUnauthorized: true, signal: options.signal,
    }, res => {
      report("https-response", { status: res.statusCode });
      resolve(new Response(Readable.toWeb(res), { status: res.statusCode, headers: res.headers }));
    });
    req.on("error", error => {
      report("https-request-failed", fixtureFailure(error));
      reject(error);
    });
    req.end(options.body);
  });
  return {
    transport: createRuntimeTransport({ endpoint, token, fetchImpl, deadlineProfile }),
    async close() {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    },
  };
}
