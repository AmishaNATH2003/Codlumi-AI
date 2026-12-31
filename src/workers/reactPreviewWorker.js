import { runReactPreview } from "./reactPreviewRuntime.js";

const send = self.postMessage.bind(self);
let started = false;
self.onmessage = async ({ data }) => {
  if (started) return;
  started = true;
  const { source, scenario, token } = data;
  // Leave the original message dispatch before executing candidate code.
  await Promise.resolve();
  try {
    const result = await runReactPreview(source, scenario);
    send({ type: "result", token, result });
  } catch (error) {
    send({ type: "error", token, message: String(error?.message || "Component preview failed.").slice(0, 500) });
  }
};
send({ type: "ready" });
