import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

test("full development launcher passes local credentials without printing them", () => {
  const root = mkdtempSync(join(tmpdir(), "codlumi-dev-"));
  try {
    mkdirSync(join(root, "scripts"));
    copyFileSync(new URL("../scripts/dev-full.mjs", import.meta.url), join(root, "scripts", "dev-full.mjs"));
    writeFileSync(join(root, ".env.local"), [
      "VITE_SUPABASE_URL=https://local-test.invalid",
      "VITE_SUPABASE_PUBLISHABLE_KEY=test-public-key",
      "SUPABASE_SERVICE_ROLE_KEY=test-service-secret",
      "GEMINI_API_KEY=test-gemini-secret",
    ].join("\n"));
    const fakeNpm = join(root, "fake-npm.cjs");
    writeFileSync(fakeNpm, [
      'const assert = require("node:assert/strict");',
      'assert.deepEqual(process.argv.slice(2), ["exec", "--", "vercel", "dev", "--port", "3001"]);',
      'assert.equal(process.env.SUPABASE_URL, "https://local-test.invalid");',
      'assert.equal(process.env.SUPABASE_PUBLISHABLE_KEY, "test-public-key");',
      'assert.equal(process.env.SUPABASE_SERVICE_ROLE_KEY, "test-service-secret");',
      'assert.equal(process.env.GEMINI_API_KEY, "test-gemini-secret");',
      'console.log("launcher environment verified");',
    ].join("\n"));
    const env = { ...process.env, npm_execpath: fakeNpm };
    for (const name of ["SUPABASE_URL", "VITE_SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY"]) delete env[name];
    const result = spawnSync(process.execPath, [join(root, "scripts", "dev-full.mjs"), "--port", "3001"], {
      cwd: root, env, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), "launcher environment verified");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
