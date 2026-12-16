import process from "node:process";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { challenges } from "../src/data/challenges.js";

const base = new URL(process.env.TEST_BASE_URL || "http://localhost:3000");
assert(["localhost", "127.0.0.1"].includes(base.hostname) && base.protocol === "http:", "Local HTTP server required");
assert.equal(process.env.TEST_ALLOW_ACTIVITY_WRITE, "yes", "Explicit consent to write test activity required");
const challenge = challenges[1];
const files = {...challenge.files, "UserService.java": `import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
@Service
public class UserService {
    private final UserRepository repository;
    public UserService(UserRepository repository) { this.repository = repository; }
    public User findById(int id) {
        if (id <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid ID");
        return repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }
}`};
assert(challenge.checks.every(check=>check.check(files)), "Fixture must satisfy source checks");

const browser = await chromium.launch({ headless: false });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(base.href);
  console.log("Log in in the opened browser using a dedicated verified test account. Skip onboarding if shown.");
  await page.getByRole("heading", { name: /Welcome to your workspace/i }).waitFor({ timeout: 300000 });
  await page.getByRole("navigation").getByRole("button", { name: "Assessments", exact: true }).click();
  await page.locator("article").filter({ hasText: "Debug a Java REST API" }).getByRole("button", { name: "View challenge" }).click();
  await page.locator(".monaco-editor .view-lines").first().waitFor();
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(files["UserService.java"]);
  const evaluationResponse = page.waitForResponse(r => new URL(r.url()).pathname === "/api/evaluate" && r.request().method() === "POST", { timeout: 120000 });
  await page.getByRole("button", { name: "Evaluate Solution with AI" }).click();
  const evaluated = await evaluationResponse;
  assert.equal(evaluated.status(), 200, "Evaluation API failed");
  const result = await evaluated.json();
  assert.equal(typeof result.completionProof, "string", "Missing signed completion proof");
  const completionResponse = page.waitForResponse(r => new URL(r.url()).pathname === "/api/complete-assessment" && r.request().method() === "POST", { timeout: 120000 });
  await page.getByRole("button", { name: "Submit Assessment", exact: true }).click({ timeout: 120000 });
  const completed = await completionResponse;
  assert.equal(completed.status(), 200, "Completion API failed");
  assert.equal((await completed.json()).recorded, true);
  await page.getByText("Assessment saved. Verified practice activity recorded.", { exact: true }).waitFor();
  console.log("PASS: browser login, editor, live AI evaluation and verified activity submission.");
} finally {
  await browser.close();
}
