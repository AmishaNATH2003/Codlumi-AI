import { defineConfig } from "vite";
import process from "node:process";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { reactPreviewPlugin } from "./scripts/react-preview-plugin.mjs";
import { localMonacoPlugin } from "./scripts/local-monaco-plugin.mjs";

// Only Playwright's isolated server uses the fake Supabase client.
const isE2E = process.env.DEVARENA_E2E === "1";

export default defineConfig({
  plugins: [localMonacoPlugin(), react(), tailwindcss(), reactPreviewPlugin()],
  // SQL worker and lazy ZIP export imports must be optimized at startup,
  // not on a learner\'s first query or download.
  optimizeDeps: { include: ["sql.js", "jszip"] },
  ...(isE2E
    ? {
        resolve: {
          alias: [{
            find: "@supabase/supabase-js",
            replacement: fileURLToPath(
              new URL("./tests/mocks/supabaseClient.mjs", import.meta.url)
            ),
          }],
        },
      }
    : {}),
});
