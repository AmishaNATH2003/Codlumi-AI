import { rolldown } from "rolldown";
import { fileURLToPath } from "node:url";

const publicId = "virtual:codlumi-react-preview-worker";
const resolvedId = "\0" + publicId;
const entry = fileURLToPath(new URL("../src/workers/reactPreviewWorker.js", import.meta.url));

// Build one self-contained classic worker. The opaque iframe cannot fetch
// application modules or CDN imports, including during Vite development.
export function reactPreviewPlugin() {
  return {
    name: "codlumi-react-preview",
    resolveId(id) { return id === publicId ? resolvedId : null; },
    async load(id) {
      if (id !== resolvedId) return null;
      this.addWatchFile(entry);
      this.addWatchFile(fileURLToPath(new URL("../src/workers/reactPreviewRuntime.js", import.meta.url)));
      this.addWatchFile(fileURLToPath(new URL("../src/utils/reactPreview.js", import.meta.url)));
      const bundle = await rolldown({
        input: entry,
        platform: "browser",
        transform: { define: { "process.env.NODE_ENV": JSON.stringify("development"), global: "globalThis" } },
      });
      try {
        const { output } = await bundle.generate({ format: "iife", minify: true, codeSplitting: false });
        if (output.length !== 1 || output[0].type !== "chunk" || output[0].imports.length || output[0].dynamicImports.length) {
          throw new Error("React preview must be a single self-contained worker.");
        }
        return "export default " + JSON.stringify(output[0].code) + ";";
      } finally {
        await bundle.close();
      }
    },
  };
}
