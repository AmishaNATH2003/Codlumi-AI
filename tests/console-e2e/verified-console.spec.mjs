import { test, expect } from "@playwright/test";

const artifactId = "b19caaf8-1f71-4e2b-8b78-64605675a555";
const generationId = "95f51e17-8dab-4bc4-a855-1bcbb46d91ea";
const jobIds = ["a291f3eb-fcdf-4eb4-b65a-ca47b4f689e0","6b2e4f3c-21a5-4820-a620-8cb45f91cc08"];
const artifact = {
  id:artifactId, runtime:"java21", title:"Verified cart console fixture",
  description:"Repair a simple quantity calculation.", technology:"java", difficulty:"beginner",
  startingFile:"Main.java", instructions:["Inspect the calculation."],
  files:{
    "Main.java":"class Main { public static void main(String[] args) { System.out.println(Cart.total(new java.util.Scanner(System.in).nextInt())); } }",
    "Cart.java":"class Cart { static int total(int n) { return n*2; } }",
  },
  tests:[{id:"first",description:"Known input"},{id:"second",description:"Another input"}],
};

async function openGenerator(page) {
  // Never fall through to a live API in this test environment.
  await page.route("**/api/**",route=>route.fulfill({status:503,json:{error:"Unmocked browser fixture API"}}));
  await page.goto("/");
  await page.getByRole("button",{name:"Sign In",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Welcome back"})).toBeVisible();
  await page.getByLabel("Email address").fill("console-qa@example.com");
  await page.locator("#auth-password").fill("testing-only-password");
  await page.getByRole("button",{name:"Sign In",exact:true}).click();
  await page.getByRole("button",{name:"Skip setup"}).click();
  await expect(page.getByRole("heading",{name:/Welcome to your workspace/i})).toBeVisible();
  const mobile=page.getByRole("button",{name:"Open navigation"});
  if(await mobile.isVisible())await mobile.click();
  await page.getByRole("navigation").getByRole("button",{name:"Assessments",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Generate assessment with AI"})).toBeVisible();
}
function authorized(route) {
  expect(route.request().headers().authorization).toBe("Bearer fake-e2e-token");
  return route.request().postDataJSON();
}

test("verified Java console submits current files and stdin, shows real-shaped output and compiler errors without grading",async({page})=>{
  await openGenerator(page);
  const generation=[];
  await page.route("**/api/generated-assessment",async route=>{
    const body=authorized(route);
    generation.push(body);
    if(body.action==="submit"){
      expect(body).toEqual({action:"submit",difficulty:"beginner"});
      return route.fulfill({status:202,json:{id:generationId,status:"queued"}});
    }
    if(body.action==="status"){
      expect(body.id).toBe(generationId);
      return route.fulfill({json:{id:generationId,status:"completed",artifactId}});
    }
    expect(body).toEqual({action:"read",id:artifactId});
    return route.fulfill({json:artifact});
  });
  const submissions=[], polls=[];
  await page.route("**/api/submit-execution",async route=>{
    const body=authorized(route);
    submissions.push(body);
    expect(body.assessmentId).toBe(artifactId);
    expect(body.mode).toBe("console");
    expect(Object.keys(body).sort()).toEqual(["assessmentId","files","mode","stdin"]);
    return route.fulfill({status:202,json:{id:jobIds[submissions.length-1],status:"queued"}});
  });
  await page.route("**/api/execution-status",async route=>{
    const body=authorized(route);
    const index=jobIds.indexOf(body.jobId);
    expect(index).toBeGreaterThanOrEqual(0);
    polls.push(body.jobId);
    if(index===0 && polls.filter(id=>id===body.jobId).length===1){
      return route.fulfill({json:{id:body.jobId,status:"running"}});
    }
    const result=index===0 ?
      {kind:"console",outcome:"exited",stdout:"42\n",stderr:"",exitCode:0,outputLimitExceeded:false,testsExecuted:false} :
      {kind:"console",outcome:"compile_error",stdout:"",stderr:"Main.java:1: error: illegal start of type",exitCode:1,outputLimitExceeded:false,testsExecuted:false};
    return route.fulfill({json:{id:body.jobId,status:"completed",result}});
  });
  await expect(page.getByText("Verified generation",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Generate Assessment",exact:true}).click();
  await expect(page.getByText("Assessment generated successfully")).toBeVisible({timeout:30000});
  expect(generation.map(item=>item.action)).toEqual(["submit","status","read"]);
  await page.getByRole("button",{name:"Start Assessment"}).click();
  await expect(page.getByRole("heading",{name:artifact.title})).toBeVisible();
  const terminal=page.getByRole("region",{name:"Program terminal"});
  const run=terminal.getByRole("button",{name:"Run Code",exact:true});
  const stdin=terminal.getByLabel("Standard input (optional)");
  await expect(run).toBeEnabled();
  await expect(page.getByRole("button",{name:"Run Tests",exact:true})).toBeEnabled();
  await stdin.fill("21\n");
  await run.click();
  await expect(terminal.getByRole("button",{name:"Running..."})).toBeDisabled();
  await expect(terminal.getByText("Running",{exact:true})).toBeVisible();
  await expect(terminal.locator('pre[aria-label="Standard output"]')).toHaveText("42");
  await expect(terminal.getByText("Program exited · Exit code 0")).toBeVisible();
  expect(submissions[0]).toEqual({assessmentId:artifactId,files:artifact.files,mode:"console",stdin:"21\n"});
  await expect(page.getByText("Run Tests to view verified test outcomes.")).toBeVisible();
  await expect(page.getByText("AI Code Evaluation Report")).toHaveCount(0);
  // Monaco's model is updated directly to make this deterministic on touch and
  // desktop. Its real onChange handler must update the execution snapshot.
  await expect(page.locator(".monaco-editor .view-lines").first()).toContainText("class Main");
  const invalid="class Main { invalid syntax }";
  await page.evaluate(value=>{
    const model=window.monaco.editor.getModels().find(model=>model.uri.path.endsWith("/Main.java"));
    if(!model)throw new Error("No Main.java model");
    model.setValue(value);
  },invalid);
  await expect(page.locator(".monaco-editor .view-lines").first()).toContainText("invalid syntax");
  await expect(terminal.getByText("Output refers to earlier code or input.")).toBeVisible();
  await run.click();
  await expect(terminal.getByText("Compilation error · Exit code 1")).toBeVisible();
  await expect(terminal.locator('pre[aria-label="Compiler or runtime diagnostics"]')).toContainText("illegal start of type");
  expect(submissions[1]).toEqual({assessmentId:artifactId,files:{...artifact.files,"Main.java":invalid},mode:"console",stdin:"21\n"});
  expect(submissions).toHaveLength(2);
  expect(polls).toEqual([jobIds[0],jobIds[0],jobIds[1]]);
  await expect(page.getByText("Run Tests to view verified test outcomes.")).toBeVisible();
});

test("static AI response cannot claim verified runtime even when all browser flags are enabled",async({page})=>{
  await openGenerator(page);
  let submitted=0;
  await page.route("**/api/submit-execution",async route=>{
    submitted++;
    return route.fulfill({status:403,json:{error:"Unverified"}});
  });
  await page.route("**/api/generate-assessment",async route=>{
    expect(authorized(route).technology).toBe("sql");
    return route.fulfill({json:{assessment:{...artifact,title:"Unverified static fixture"}}});
  });
  await page.getByRole("radio",{name:"SQL",exact:true}).check();
  await expect(page.getByText("AI static review",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Generate Assessment",exact:true}).click();
  await expect(page.getByText("Assessment generated successfully")).toBeVisible();
  await page.getByRole("button",{name:"Start Assessment"}).click();
  await expect(page.getByRole("heading",{name:"Unverified static fixture"})).toBeVisible();
  const terminal=page.getByRole("region",{name:"Program terminal"});
  await expect(terminal.getByRole("button",{name:"Run Code",exact:true})).toBeDisabled();
  await expect(terminal.getByText(/Standalone execution requires a verified Java console project/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Run Tests",exact:true})).toBeDisabled();
  expect(submitted).toBe(0);
});
