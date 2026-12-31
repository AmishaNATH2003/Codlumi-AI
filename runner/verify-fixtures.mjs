import { mkdtempSync, cpSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { challenges } from "../src/data/challenges.js";

import { validateExecutionResult } from "../server/executionResult.mjs";

const root = mkdtempSync(join(tmpdir(), "codlumi-fixture-"));
try {
  const requested = process.argv[2];
  if (requested !== undefined && !["reference", "broken"].includes(requested)) throw new Error("Unknown trusted fixture");
  for (const variant of requested ? [requested] : ["reference", "broken"]) {
    const project = join(root, variant);
    cpSync(fileURLToPath(new URL("./java-rest/", import.meta.url)), project, {
      recursive: true, filter: path => !/[\\/]target(?:[\\/]|$)/.test(path)
    });
    if (variant === "broken") {
      for (const name of ["UserController.java", "UserService.java"]) {
        writeFileSync(join(project, "src", "main", "java", name), challenges[1].files[name]);
      }
    }
    const name = "codlumi-fixture-" + variant + "-" + process.pid;
    let run;
    try {
      run = spawnSync("docker", ["run", "--rm", "--name", name, "--network=none", "--log-driver=none", "--memory=768m", "--cpus=1", "--pids-limit=128", "--cap-drop=ALL", "--security-opt=no-new-privileges", "--mount", "type=bind,source=" + project + ",target=/project", "-v", "codlumi-maven-cache:/root/.m2:ro", "-w", "/project", "maven:3.9-eclipse-temurin-21", "mvn", "-o", "-B", "test"], {stdio:"inherit", timeout:120000});
    } finally {
      spawnSync("docker", ["rm", "-f", name], {stdio:"ignore", timeout:15000});
    }
    if (run.error || run.signal || run.status === null) throw new Error("Execution interrupted");
    const report = readFileSync(join(project, "target", "surefire-reports", "TEST-UserApiTest.xml"), "utf8");
    const suite = report.match(/<testsuite\b[^>]*>/)?.[0] || "";
    const count = key => Number(suite.match(new RegExp('\\b' + key + '="(\\d+)"'))?.[1] ?? NaN);
    if (count("tests") !== 4 || count("skipped") !== 0) throw new Error("Incomplete test suite");
    const failed = count("failures") + count("errors");
    if (!Number.isFinite(failed) || (variant === "reference" ? run.status !== 0 || failed !== 0 : run.status !== 1 || failed === 0)) throw new Error("Unexpected result for " + variant);
    // Trusted fixture reports only; candidate-controlled XML is not a grading oracle.
    const expectedIds = ["zeroRejected", "negativeRejected", "existingUser", "missingUser"];
    const tests = [...report.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)].map(match => ({
      id: match[1].match(/\bname="([^"]+)"/)?.[1],
      status: /<(?:failure|error)\b/.test(match[2] || "") ? "failed" : /<skipped\b/.test(match[2] || "") ? "timeout" : "passed"
    }));
    const score = validateExecutionResult({tests}, expectedIds);
    if (!score.testsExecuted || score.passed !== 4-failed) throw new Error("Inconsistent fixture report");
    console.log(variant + ": " + score.passed + "/" + score.total + " passed; correctness=" + score.correctness);
    console.log(JSON.stringify({variant, tests, ...score}));
  }
  console.log("CODLUMI_FIXTURE_VERIFICATION_PASSED");
} finally {
  rmSync(root, {recursive:true, force:true});
}
