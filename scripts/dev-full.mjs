import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import process from "node:process";

const root = fileURLToPath(new URL("../", import.meta.url));
const envFile = fileURLToPath(new URL("../.env.local", import.meta.url));

// Vite reads .env.local automatically, but local API functions need the
// environment inherited by the Vercel dev process. Do not log any values.
if (existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch {
    console.error("Unable to load .env.local. Check its format and permissions.");
    process.exit(1);
  }
}

if (!process.env.SUPABASE_URL && process.env.VITE_SUPABASE_URL) {
  process.env.SUPABASE_URL = process.env.VITE_SUPABASE_URL;
}
if (!process.env.SUPABASE_PUBLISHABLE_KEY && process.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  process.env.SUPABASE_PUBLISHABLE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
}

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  console.error("Start the full development server with npm run dev:full.");
  process.exit(1);
}

// Use npm's own JS entry point instead of a shell or platform-specific executable.
const result = spawnSync(
  process.execPath,
  [npmCli, "exec", "--", "vercel", "dev", ...process.argv.slice(2)],
  { cwd: root, stdio: "inherit", env: process.env }
);
if (result.error) console.error("Unable to start the Vercel development server.");
process.exitCode = result.status ?? 1;
