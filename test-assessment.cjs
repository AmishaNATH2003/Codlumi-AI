const { apiFetch } = require("./scripts/live-api-client.cjs");

async function testAssessment() {
  try {
    const response = await apiFetch(
      "/api/generate-assessment",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          technology: "java",
          difficulty: "beginner",
        }),
      }
    );

    const data = await response.json();
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${data.error || "API request failed"}`);

    console.log("Status:", response.status);

    if (!response.ok) {
      console.log("Error:", data.error);
      return;
    }

    const assessment = data.assessment;
    if (!assessment?.title || !assessment.files || !Object.keys(assessment.files).length) throw new Error("Invalid assessment response");

    console.log("Title:", assessment.title);
    console.log("Description:", assessment.description);
    console.log("Technology:", assessment.technology);
    console.log("Difficulty:", assessment.difficulty);
    console.log("Starting file:", assessment.startingFile);
    console.log("Files:", Object.keys(assessment.files));
    console.log("Instructions:", assessment.instructions);
  } catch (error) {
    console.error("Request failed:", error.message);
    process.exitCode = 1;
  }
}

testAssessment();
