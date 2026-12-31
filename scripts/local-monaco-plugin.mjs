import { cp, copyFile, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const version = "0.57.0";

// Use Monaco's prebuilt assets instead of making a cold Vite session transform
// hundreds of editor modules. The versioned output is ignored by Git and copied
// into dist by Vite's standard public asset handling.
export function localMonacoPlugin() {
  return {
    name: "codlumi-local-monaco",
    async configResolved(config) {
      if (!config.publicDir) throw new Error("Codlumi needs Vite public assets for the local code editor.");
      const root = resolve(dirname(require.resolve("monaco-editor")), "../..");
      const metadata = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
      if (metadata.version !== version) throw new Error("Update the local Monaco asset path to match the pinned editor version.");
      const destination = join(config.publicDir, "codlumi-monaco", version);
      await mkdir(destination, { recursive: true });
      await cp(join(root, "min", "vs"), join(destination, "vs"), { recursive: true, force: true });
      await copyFile(join(root, "LICENSE"), join(destination, "LICENSE"));
      await copyFile(join(root, "ThirdPartyNotices.txt"), join(destination, "ThirdPartyNotices.txt"));
    },
  };
}
