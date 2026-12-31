// The iframe receives no account/session information and no candidate HTML.
// Its opaque origin, CSP and disposable Worker are separate controls.
const frameDocument = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'">
<script>
let started = false;
addEventListener("message", event => {
  if (started || event.source !== parent || event.ports.length !== 1 || event.data?.type !== "start") return;
  started = true;
  const port = event.ports[0];
  const { bundle, source, scenario } = event.data;
  let worker;
  let url;
  let finished = false;
  const token = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
  function finish(message) {
    if (finished) return;
    finished = true;
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
    port.postMessage(message);
    port.close();
  }
  try {
    url = URL.createObjectURL(new Blob([bundle], { type: "text/javascript" }));
    worker = new Worker(url);
    worker.onerror = () => finish({ type: "error", message: "React preview worker failed." });
    worker.onmessageerror = () => finish({ type: "error", message: "Could not read preview output." });
    let ready = false;
    worker.onmessage = ({ data }) => {
      if (finished || !data || typeof data !== "object") return;
      if (!ready && data.type === "ready") {
        ready = true;
        port.postMessage({ type: "ready" });
        worker.postMessage({ source, scenario, token });
      } else if (ready && data.token === token && data.type === "result") {
        finish({ type: "result", result: data.result });
      } else if (ready && data.token === token && data.type === "error") {
        finish({ type: "error", message: String(data.message).slice(0, 500) });
      }
    };
    port.onmessage = ({ data }) => {
      if (data?.type === "cancel") finish({ type: "cancelled" });
    };
  } catch {
    finish({ type: "error", message: "Could not initialize the isolated React preview." });
  }
}, { once: true });
</script>`;

export function launchReactPreview({ bundle, source, scenario, onMessage }) {
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.title = "Isolated React preview runtime";
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("referrerpolicy", "no-referrer");
  const channel = new MessageChannel();
  let stopped = false;
  let workerFinished = false;
  channel.port1.onmessage = ({ data }) => {
    if (stopped) return;
    workerFinished = data?.type === "result" || data?.type === "error";
    onMessage(data);
  };
  frame.onload = () => {
    frame.onload = null;
    if (stopped) return;
    frame.contentWindow?.postMessage({ type: "start", bundle, source, scenario }, "*", [channel.port2]);
  };
  frame.srcdoc = frameDocument;
  document.body.appendChild(frame);
  return () => {
    if (stopped) return;
    stopped = true;
    let timer;
    function dispose() {
      clearTimeout(timer);
      channel.port1.close();
      frame.remove();
    }
    if (workerFinished) {
      dispose();
      return;
    }
    // Let the trusted frame explicitly terminate the worker before destroying
    // its document. A short fallback covers a frame that never started.
    channel.port1.onmessage = ({ data }) => {
      if (data?.type === "cancelled" || data?.type === "result" || data?.type === "error") dispose();
    };
    timer = setTimeout(dispose, 250);
    channel.port1.postMessage({ type: "cancel" });
  };
}
