import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";

const fakeChallenge = {
  title: "E2E Debugging Challenge",
  description: "Repair the calculation in a tiny project.",
  technology: "java",
  difficulty: "beginner",
  startingFile: "Calculator.java",
  instructions: ["Return the sum instead of the difference."],
  files: {
    "Calculator.java": "class Calculator { int add(int a, int b) { return a - b; } }",
    "README.md": "# Debugging challenge",
  },
};

async function login(page, email = "tester@example.com") {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Where developers become engineers." })).toBeVisible();
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await submitLogin(page, email);
}

async function submitLogin(page, email) {
  await page.getByLabel("Email address").fill(email);
  await page.locator("#auth-password").fill("testing-only-password");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.getByRole("button", { name: "Skip setup" }).click();
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/i })).toBeVisible();
}

async function navigate(page, name) {
  const mobileMenuButton = page.getByRole("button", {
    name: "Open navigation",
  });

  // Mobile sidebar is translated offscreen; Playwright's isVisible()
  // can still report its child buttons as visible.
  if (await mobileMenuButton.isVisible()) {
    await mobileMenuButton.click();
  }

  const nav = page.getByRole("navigation").getByRole("button", {
    name,
    exact: true,
  });

  await nav.click();
}

async function openAssessments(page) {
  await navigate(page, "Assessments");
  await expect(page.getByText("All assessments")).toBeVisible();
}


async function downloadProject(page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download project" }).click(),
  ]);
  const zip = await JSZip.loadAsync(await readFile(await download.path()));
  return { filename: download.suggestedFilename(), zip };
}

async function signOut(page) {
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
}

test("public login, signup and password reset screens", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Where developers become engineers." })).toBeVisible();
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.getByRole("button", { name: "Sign Up" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByRole("button", { name: "Sign In", exact: true }).last().click();
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await page.getByRole("button", { name: "Back to Login" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("mock login, dashboard, navigation and logout", async ({ page }) => {
  await login(page);
  await openAssessments(page);
  await navigate(page, "Dashboard");
  await expect(page.getByText("Your Practice Overview")).toBeVisible();
  await signOut(page);
});

test("predefined challenge opens; unchanged code is blocked", async ({ page }) => {
  await login(page);
  await openAssessments(page);
  const card = page.locator("article").filter({ hasText: "Debug a Java REST API" });
  await card.getByRole("button", { name: "View challenge" }).click();
  await expect(page.locator("details[open] > summary").filter({ hasText: /^Your task$/ })).toBeVisible();
  await expect(page.getByText("Project Explorer")).toBeVisible();
  await page.getByRole("button", { name: "Evaluate Solution with AI" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "haven't modified" })).toBeVisible();
  await page.getByRole("button", { name: "Get Hints" }).click();
  await expect(page.getByText("Debugging hints")).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator("details[open] > summary").filter({ hasText: /^Your task$/ })).toBeVisible();
});


test("predefined SQL preview executes a saved query in the browser without verified tests", async ({ page }) => {
  await login(page);
  await page.evaluate(() => localStorage.setItem(
    "devarena:v2:e2e-tester-example-com:draft:2",
    JSON.stringify({ "report.sql": "SELECT e.name, d.name AS department, e.salary FROM employees e JOIN departments d ON e.department_id = d.id WHERE e.status = 'active' ORDER BY e.salary DESC;" })
  ));
  await openAssessments(page);
  await page.locator("article").filter({ hasText: "Fix a SQL Query" }).getByRole("button", { name: "View challenge" }).click();
  const preview = page.getByRole("region", { name: "SQL query preview" });
  await preview.getByRole("button", { name: "Run SQL" }).click();
  const outcome = preview.getByRole("status").or(preview.getByRole("alert"));
  await expect(outcome).toContainText("2 row(s) returned", { timeout: 20000 });
  const rows = preview.getByRole("table", { name: "SQL results" }).getByRole("row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("Neha");
  await expect(rows.nth(1)).toContainText("95000");
  await expect(rows.nth(2)).toContainText("Asha");
  await expect(page.getByRole("button", { name: "Run Tests", exact: true })).toBeDisabled();
  await expect(preview.getByText(/not a verified assessment test/)).toBeVisible();
  // A second run must create another fresh worker and return the same rows.
  await preview.getByRole("button", { name: "Run SQL" }).click();
  await expect(outcome).toContainText("2 row(s) returned", { timeout: 20000 });
  await expect(rows).toHaveCount(3);
});


test("predefined React preview renders both mock API scenarios without verified tests", async ({ page }) => {
  await login(page);
  await page.evaluate(() => localStorage.setItem(
    "devarena:v2:e2e-tester-example-com:draft:3",
    JSON.stringify({ "Users.jsx": 'import { useEffect, useState } from "react"; export default function Users() { const [users, setUsers] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(""); useEffect(() => { async function load() { try { const response = await fetch("/api/users"); if (!response.ok) throw new Error("HTTP " + response.status); setUsers(await response.json()); } catch (err) { setError(err.message); } finally { setLoading(false); } } load(); }, []); if (loading) return <p>Loading users...</p>; if (error) return <p>{error}</p>; return <ul>{users.map(user => <li key={user.id}>{user.name}</li>)}</ul>; }' })
  ));
  await openAssessments(page);
  await page.locator("article").filter({ hasText: "Frontend API Integration" }).getByRole("button", { name: "View challenge" }).click();
  const preview = page.getByRole("region", { name: "React component preview" });
  const outcome = preview.getByRole("status").or(preview.getByRole("alert"));
  await preview.getByRole("button", { name: "Run React Preview" }).click();
  await expect(outcome).toContainText("Component rendered with the mock API", { timeout: 22000 });
  await expect(preview.getByRole("region", { name: "Before response" })).toContainText("Loading users");
  await expect(preview.getByRole("region", { name: "After response" })).toContainText("Neha");
  await preview.getByRole("radio", { name: "503 · Server error" }).check();
  await preview.getByRole("button", { name: "Run React Preview" }).click();
  await expect(outcome).toContainText("Component rendered with the mock API", { timeout: 22000 });
  await expect(preview.getByRole("region", { name: "After response" })).toContainText("HTTP 503");
  await expect(page.getByRole("button", { name: "Run Tests", exact: true })).toBeDisabled();
  await expect(page.locator('iframe[title="Isolated React preview runtime"]')).toHaveCount(0);
});

test("React preview worker has opaque origin, no real network and terminates on timeout", async ({ page }) => {
  await login(page);
  const origin = new URL(page.url()).origin;
  let networkRequests = 0;
  await page.route("**/react-preview-network-probe", route => {
    networkRequests += 1;
    return route.fulfill({ status: 200, body: "probe" });
  });
  const probe = `import { useEffect, useState } from "react";
export default function Users() {
  const [result,setResult]=useState("Waiting");
  useEffect(() => {
    async function probe() {
      let storage = "blocked";
      try { indexedDB.open("codlumi-preview-probe"); storage = "accessible"; } catch {}
      let network = "blocked";
      try { await globalThis.fetch("${origin}/react-preview-network-probe"); network = "accessible"; } catch {}
      setResult("storage " + storage + " network " + network + " origin " + self.location.origin);
    }
    probe();
  }, []);
  return <p>{result}</p>;
}`;
  const draftKey = "devarena:v2:e2e-tester-example-com:draft:3";
  await page.evaluate(({ key, code }) => localStorage.setItem(key, JSON.stringify({ "Users.jsx": code })), { key: draftKey, code: probe });
  await openAssessments(page);
  await page.locator("article").filter({ hasText: "Frontend API Integration" }).getByRole("button", { name: "View challenge" }).click();
  const preview = page.getByRole("region", { name: "React component preview" });
  await preview.getByRole("button", { name: "Run React Preview" }).click();
  await expect(preview.getByRole("region", { name: "After response" })).toContainText("storage blocked network blocked origin null", { timeout: 22000 });
  expect(networkRequests).toBe(0);
  await expect(page.locator('iframe[title="Isolated React preview runtime"]')).toHaveCount(0);
  // Load a trusted deliberately non-terminating test fixture, not user code.
  await page.getByRole("button", { name: "Back to assessments" }).click();
  await expect(page.getByText("All assessments")).toBeVisible();
  await page.evaluate(({ key }) => localStorage.setItem(key, JSON.stringify({ "Users.jsx": "export default function Users(){ while(true) {} }" })), { key: draftKey });
  await page.locator("article").filter({ hasText: "Frontend API Integration" }).getByRole("button", { name: "View challenge" }).click();
  await preview.getByRole("button", { name: "Run React Preview" }).click();
  await expect(preview.getByRole("alert")).toContainText("5-second preview limit", { timeout: 22000 });
  await expect(page.locator('iframe[title="Isolated React preview runtime"]')).toHaveCount(0);
  await expect(preview.getByRole("button", { name: "Run React Preview" })).toBeEnabled();
});


test("project ZIP includes current draft files and local task notes", async ({ page }) => {
  await login(page);
  const query = "SELECT 'practice draft';";
  await page.evaluate((code) => localStorage.setItem(
    "devarena:v2:e2e-tester-example-com:draft:2",
    JSON.stringify({ "report.sql": code })
  ), query);
  await openAssessments(page);
  await page.locator("article").filter({ hasText: "Fix a SQL Query" }).getByRole("button", { name: "View challenge" }).click();
  const { filename, zip } = await downloadProject(page);
  expect(filename).toBe("codlumi-fix-a-sql-query.zip");
  const root = "codlumi-fix-a-sql-query/";
  expect(await zip.file(root + "project/report.sql").async("string")).toBe(query);
  expect(zip.file(root + "project/schema.sql")).toBeTruthy();
  expect(zip.file(root + "project/sample-data.sql")).toBeTruthy();
  const notes = await zip.file(root + "CODLUMI-README.txt").async("string");
  expect(notes).toContain("Join employees.department_id");
  expect(notes).toContain("not a verified build");
  expect(Object.values(zip.files).filter(file => !file.dir)).toHaveLength(4);
  await expect(page.getByText("Download started · 3 files")).toBeVisible();
});

test("generated challenge works with mocked Gemini response", async ({ page }) => {
  await page.route("**/api/generate-assessment", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ assessment: fakeChallenge }),
    })
  );
  await login(page);
  await openAssessments(page);
  await page.getByRole("button", { name: "Generate Assessment", exact: true }).click();
  await expect(page.getByText("Assessment generated successfully")).toBeVisible();
  await page.getByRole("button", { name: "Start Assessment" }).click();
  await expect(page.getByRole("heading", { name: "E2E Debugging Challenge" })).toBeVisible();
  const { filename, zip } = await downloadProject(page);
  expect(filename).toBe("codlumi-e2e-debugging-challenge.zip");
  expect(await zip.file("codlumi-e2e-debugging-challenge/project/Calculator.java").async("string")).toBe(fakeChallenge.files["Calculator.java"]);
  expect(await zip.file("codlumi-e2e-debugging-challenge/project/README.md").async("string")).toBe(fakeChallenge.files["README.md"]);
  expect(Object.values(zip.files).filter(file => !file.dir)).toHaveLength(3);
  const terminal = page.getByRole("region", { name: "Program terminal" });
  await expect(terminal.getByRole("button", { name: "Run Code" })).toBeDisabled();
  await expect(terminal.getByText(/Standalone execution requires a verified Java console project/)).toBeVisible();
  await expect(terminal.getByText("No runtime connection enabled.")).toBeVisible();
  await page.getByRole("button", { name: "Evaluate Solution with AI" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "haven't modified" })).toBeVisible();
});

test("a second user's account does not read the first user's saved draft", async ({ page }) => {
  let editorCdnRequests = 0;
  await page.route("**/monaco-editor@*/**", route => {
    editorCdnRequests += 1;
    return route.abort();
  });
  await login(page, "one@example.com");
  await page.evaluate(() => localStorage.setItem(
    "devarena:v2:e2e-one-example-com:draft:1",
    JSON.stringify({ "UserService.java": "// private draft user one" })
  ));
  // Verify the real editor loads that user's saved model without the CDN.
  await openAssessments(page);
  await page.locator("article").filter({ hasText: "Debug a Java REST API" }).getByRole("button", { name: "View challenge" }).click();
  await expect(page.locator(".monaco-editor .view-lines").first()).toContainText("private draft user one");
  await signOut(page);
  // Sign into the second account in the same document, without clearing
  // Monaco's in-memory state through a page reload.
  await submitLogin(page, "two@example.com");
  await openAssessments(page);
  const card = page.locator("article").filter({ hasText: "Debug a Java REST API" });
  await card.getByRole("button", { name: "View challenge" }).click();
  await expect(page.getByText("Project Explorer")).toBeVisible();
  const secondDraft = await page.evaluate(
    () => localStorage.getItem("devarena:v2:e2e-two-example-com:draft:1")
  );
  expect(secondDraft).toBeNull();
  const visibleCode = page.locator(".monaco-editor .view-lines").first();
  await expect(visibleCode).toContainText("import org.springframework.stereotype.Service;");
  await expect(visibleCode).not.toContainText("private draft user one");
  const { zip } = await downloadProject(page);
  const exportedCode = await zip.file("codlumi-debug-a-java-rest-api/project/UserService.java").async("string");
  expect(exportedCode).toContain("import org.springframework.stereotype.Service;");
  expect(exportedCode).not.toContain("private draft user one");
  expect(editorCdnRequests).toBe(0);
});

test("onboarding preferences prioritize the selected technology and persist on reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.getByLabel("Email address").fill("onboarding@example.com");
  await page.locator("#auth-password").fill("testing-only-password");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.getByRole("button", { name: "Student", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "SQL", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Build practical skills", exact: true }).click();
  await page.getByRole("button", { name: "Open dashboard" }).click();
  await expect(page.locator("article").filter({ has: page.getByRole("button", { name: "View challenge", exact: true }) }).first()).toContainText("Fix a SQL Query");
  await page.reload();
  await expect(page.locator("article").filter({ has: page.getByRole("button", { name: "View challenge", exact: true }) }).first()).toContainText("Fix a SQL Query");
});

test("failed lazy page download preserves navigation and offers reload", async ({ page }) => {
  await login(page);
  const moduleUrl = /\/src\/components\/AccountSettings\.jsx(?:\?|$)/;
  let blocked = 0;
  await page.route(moduleUrl, async route => {
    blocked++;
    await route.abort("failed");
  });
  await navigate(page, "Settings");
  await expect(page.getByRole("heading", { name: "Unable to load this section" })).toBeVisible();
  expect(blocked).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Reload app" })).toBeVisible();
  await navigate(page, "Dashboard");
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/i })).toBeVisible();
  await navigate(page, "Settings");
  await expect(page.getByRole("heading", { name: "Unable to load this section" })).toBeVisible();
  await page.unroute(moduleUrl);
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: frame => frame === page.mainFrame() }),
    page.getByRole("button", { name: "Reload app" }).click(),
  ]);
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/i })).toBeVisible();
  const loaded = page.waitForResponse(response => moduleUrl.test(response.url()) && response.ok());
  await navigate(page, "Settings");
  await loaded;
  await expect(page.getByRole("heading", { name: "Unable to load this section" })).toHaveCount(0);
});

test("failed generator download leaves dashboard usable", async ({ page }) => {
  await login(page);
  const moduleUrl = /\/src\/components\/GenerateAssessment\.jsx(?:\?|$)/;
  let blocked = 0;
  await page.route(moduleUrl, async route => {
    blocked++;
    await route.abort("failed");
  });
  await page.getByRole("button", { name: "Generate assessment", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Unable to load this section" })).toBeVisible();
  expect(blocked).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { name: /Welcome to your workspace/i })).toBeVisible();
  await page.getByRole("button", { name: "Close generator" }).click();
  await expect(page.getByRole("heading", { name: "Unable to load this section" })).toHaveCount(0);
  await expect(page.getByText("Your Practice Overview")).toBeVisible();
});

test("generator configuration is selectable and missing API explains recovery", async ({ page }) => {
  let requestedConfig;
  await page.route("**/api/generate-assessment", async route => {
    requestedConfig = route.request().postDataJSON();
    await route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" });
  });
  await login(page);
  await openAssessments(page);
  await page.getByRole("radio", { name: "SQL", exact: true }).check();
  await page.getByRole("radio", { name: "Advanced", exact: true }).check();
  await expect(page.getByRole("radio", { name: "SQL", exact: true })).toBeChecked();
  await expect(page.getByText("SQL project", { exact: true })).toBeVisible();
  await expect(page.getByText("Advanced · Debugging", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Generate Assessment", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("HTTP 404");
  await expect(page.getByRole("alert")).toContainText("npm run dev:full");
  expect(requestedConfig).toEqual({ technology: "sql", difficulty: "advanced" });
  await expect(page.getByRole("button", { name: "Generate Assessment", exact: true })).toBeEnabled();
});

test("coach keeps wrapped guidance readable and stays inside workspace", async ({ page }) => {
  let requestData;
  await page.route("**/api/coach", async route => {
    requestData = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ reply: "### Race condition\nMultiple\nworker threads can enqueue the task.\n\n1. Inspect the active file.\n2. Check synchronization." }),
    });
  });
  await login(page);
  await openAssessments(page);
  await page.locator("article").filter({ hasText: "Debug a Java REST API" }).getByRole("button", { name: "View challenge" }).click();
  await page.getByRole("button", { name: "Find the bug", exact: true }).click();
  const log = page.getByRole("log", { name: "Debugging conversation" });
  await expect(log.getByText("Multiple worker threads can enqueue the task.", { exact: true })).toBeVisible();
  await expect(log.locator("ol li")).toHaveCount(2);
  expect(requestData.message).toBe("Find the bug");
  expect(requestData.activeFile).toBeTruthy();
  expect(await page.locator(".cl-coach-studio").evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1)).toBe(true);
  await expect(page.getByRole("textbox", { name: "Ask the debugging coach" })).toBeVisible();
});

test("static review report shows derived scores and separates source checks from runtime tests", async ({ page }) => {
  let submittedData;
  await page.route("**/api/evaluate", async route => {
    submittedData = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        evaluation: {
          correctness: 81, codeQuality: 75, requirements: 90,
          summary: "Some functional requirements remain unresolved.",
          strengths: ["Readable structure"],
          issues: ["An input check is missing"],
          improvements: ["Add null validation"],
        },
        overallScore: 82, evaluationType: "ai-static-review", testsExecuted: false,
        sourceChecks: { checks: [
          { name: "Input validation", passed: false, hint: "Validate inputs" },
          { name: "Response structure", passed: true, hint: "" },
        ] },
      }),
    });
  });
  await login(page);
  await page.evaluate(() => localStorage.setItem(
    "devarena:v2:e2e-tester-example-com:draft:1",
    JSON.stringify({ "UserService.java": "class UserService { /* revised fixture */ }" })
  ));
  await openAssessments(page);
  await page.locator("article").filter({ hasText: "Debug a Java REST API" }).getByRole("button", { name: "View challenge" }).click();
  await page.getByRole("button", { name: "Evaluate Solution with AI" }).click();
  const report = page.getByRole("region", { name: "AI Code Evaluation Report" });
  await expect(report).toBeVisible();
  await expect(report.getByText("82%", { exact: true })).toBeVisible();
  await expect(report.getByText("Not runtime verified", { exact: true })).toBeVisible();
  await expect(report.getByText("1 of 2 matched", { exact: true })).toBeVisible();
  await expect(report.getByText("An input check is missing", { exact: true })).toBeVisible();
  await expect(report.getByRole("button", { name: "Submit Assessment" })).toBeEnabled();
  expect(submittedData.files["UserService.java"]).toContain("revised fixture");
  await report.getByRole("button", { name: "Submit Assessment" }).click();
  await expect(page.getByText("Assessment saved to Supabase successfully.", { exact: true })).toBeVisible();
  await navigate(page, "Dashboard");
  const personal = page.getByRole("region", { name: "Personal AI reviews" });
  await expect(personal.getByText("Latest AI review", { exact: true }).locator("..")).toContainText("82%");
  await expect(personal.getByText("Submitted reviews", { exact: true }).locator("..")).toContainText("1");
  await navigate(page, "My Progress");
  await expect(page.getByText("Average AI coding review", { exact: true }).locator("..")).toContainText("82%");
});

test("saved generated interview retries incomplete AI feedback and completes exactly five questions", async ({ page }) => {
  let rejectedOnce = false;
  const requests = [];
  await page.route("**/api/interview", async route => {
    const payload = route.request().postDataJSON();
    requests.push(payload);
    const questionNumber = payload.questionNumber;
    let body;
    if (payload.action === "start") {
      body = { question: "Interview prompt 1" };
    } else {
      const incomplete = questionNumber === 1 && !rejectedOnce;
      rejectedOnce = true;
      body = {
        score: 60 + questionNumber * 5,
        feedback: "Explain the implementation and testing rationale.",
        strengths: ["Clear explanation"],
        improvements: ["Mention edge cases"],
        nextQuestion: incomplete || questionNumber === 5 ? null : `Interview prompt ${questionNumber + 1}`,
      };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });

  await login(page);
  await page.evaluate(() => {
    localStorage.setItem("devarena:v2:e2e-tester-example-com:assessment-progress", JSON.stringify({
      "past-generated": { title: "Previous generated project", completed: true, submittedFiles: { "Example.java": "submitted solution" } },
    }));
    localStorage.setItem("devarena-draft-past-generated", JSON.stringify({ "Example.java": "legacy shared code" }));
  });
  await navigate(page, "Interview Practice");
  await page.getByRole("radio", { name: /Real Interview Simulation/ }).check();
  await page.getByRole("button", { name: /Assignment-Based Interview/ }).click();
  await page.getByLabel("Select Assignment").selectOption("past-generated");
  await expect(page.getByText(/Code used: Submitted solution/)).toBeVisible();
  await page.getByRole("button", { name: "Start AI Interview" }).click();
  await expect(page.getByText("Interview prompt 1", { exact: true })).toBeVisible();
  const answer = page.getByRole("textbox", { name: "Interview answer" });
  await answer.fill("My first explanation.");
  await page.getByRole("button", { name: "Submit Answer" }).click();
  await expect(page.getByRole("alert")).toContainText("Your answer is preserved");
  await expect(answer).toHaveValue("My first explanation.");
  await expect(page.getByRole("heading", { name: "Your performance report" })).toHaveCount(0);

  await page.getByRole("button", { name: "Submit Answer" }).click();
  for (let number = 2; number <= 5; number++) {
    await expect(page.getByText(`Interview prompt ${number}`, { exact: true })).toBeVisible();
    await answer.fill(`Explanation for question ${number}.`);
    await page.getByRole("button", { name: "Submit Answer" }).click();
  }
  await expect(page.getByRole("heading", { name: "Your performance report" })).toBeVisible();
  await expect(page.getByText("5/5", { exact: true })).toBeVisible();
  await expect(page.getByText("Highest answer score", { exact: true })).toBeVisible();
  expect(requests[0].assessment.codeSummary).toContain("submitted solution");
  expect(requests[0].assessment.codeSummary).not.toContain("legacy shared code");
  expect(requests.filter(request => request.action === "answer").map(request => request.questionNumber)).toEqual([1, 1, 2, 3, 4, 5]);
  const result = await page.evaluate(() => JSON.parse(localStorage.getItem("devarena:v2:e2e-tester-example-com:interview-progress")));
  expect(result.questionsAnswered).toBe(5);
  expect(result.totalQuestions).toBe(5);
  expect(result.completed).toBe(true);
  expect(result.assessmentId).toBe("past-generated");
});

test("personal practice streak counts cloud submissions while verified activity stays separate", async ({ page }) => {
  await login(page);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    const own = "e2e-tester-example-com";
    localStorage.setItem("devarena-e2e-data", JSON.stringify({
      assessment_progress: [
        { user_id: own, assessment_id: "a", title: "First review", completed_at: now, status: "completed", score: 95, result: { evaluationType: "ai-static-review" } },
        { user_id: own, assessment_id: "b", title: "Second review", completed_at: now, status: "completed", score: 97, result: { evaluationType: "ai-static-review" } },
        { user_id: "another-user", assessment_id: "c", completed_at: now, title: "Other review", status: "completed", result: { evaluationType: "ai-static-review" } },
      ],
      interview_attempts: [
        { user_id: own, id: "finished", title: "Java interview", completed_at: now, questions_count: 5, score: 80, result: { evaluationType: "ai-interview-review", completed: true, totalQuestions: 5 } },
        { user_id: own, id: "partial", title: "Partial interview", completed_at: now, questions_count: 1, score: 100, result: { evaluationType: "ai-interview-review", completed: true, totalQuestions: 1 } },
      ],
      codlumi_verified_activity: [
        { user_id: "another-user", proof_id: "other-proof", kind: "assessment", completed_at: now },
      ],
    }));
  });
  await navigate(page, "My Progress");
  const personal = page.getByRole("region", { name: "Personal practice streak" });
  await expect(personal.getByText("3 activities today", { exact: true })).toBeVisible();
  await expect(personal.getByText("Current streak", { exact: true }).locator("..")).toContainText("1 day");
  await expect(personal.getByText("Active days", { exact: true }).locator("..")).toContainText("1 day");
  await personal.getByRole("button", { name: "Verified activity" }).click();
  const verified = page.getByRole("region", { name: "Verified practice streak" });
  await expect(verified.getByText("Current streak", { exact: true }).locator("..")).toContainText("0 days");
  await expect(verified.getByText(/Complete a server-verified assessment/)).toBeVisible();
  await verified.getByRole("button", { name: "Personal practice" }).click();
  await expect(personal.getByText("3 activities today", { exact: true })).toBeVisible();
});

test("daily challenge stays compact and annual calendar fits wide dashboards", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  const daily = page.getByRole("region", { name: "Daily challenge" });
  const streak = page.getByRole("region", { name: "Personal practice streak" });
  const calendar = streak.getByLabel("Annual activity calendar; scroll horizontally on narrow screens");
  await expect(daily).toBeVisible();
  await expect(calendar).toBeVisible();
  const dailyBox = await daily.boundingBox();
  const streakBox = await streak.boundingBox();
  expect(dailyBox.height).toBeLessThan(260);
  expect(streakBox.y).toBeGreaterThanOrEqual(dailyBox.y + dailyBox.height);
  expect(Math.abs(dailyBox.width - streakBox.width)).toBeLessThanOrEqual(2);
  expect(await calendar.evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
  await expect(calendar.locator(".cl-heatmap [data-level]")).toHaveCount(365);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(daily.getByRole("button", { name: "Start daily challenge" })).toBeVisible();
  expect(await daily.evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
  expect(await streak.evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
  expect(await calendar.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await streak.getByRole("button", { name: "Verified activity" }).click();
  const verifiedCalendar = page.getByRole("region", { name: "Verified practice streak" }).getByLabel("Annual activity calendar; scroll horizontally on narrow screens");
  await expect(verifiedCalendar).toBeVisible();
  await expect.poll(() => verifiedCalendar.evaluate(el => el.scrollWidth - el.clientWidth - el.scrollLeft)).toBeLessThanOrEqual(2);
});
