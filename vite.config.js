import { defineConfig } from "vite";
import process from "node:process";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { reactPreviewPlugin } from "./scripts/react-preview-plugin.mjs";

// Only Playwright's isolated server uses the fake Supabase client.
const isE2E = process.env.DEVARENA_E2E === "1";

export default defineConfig({
  plugins: [react(), tailwindcss(), reactPreviewPlugin()],
  // The SQL engine is imported only inside a worker; discover it at startup
  // so the first query cannot trigger late dependency optimization and reload.
  optimizeDeps: { include: ["sql.js"] },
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
