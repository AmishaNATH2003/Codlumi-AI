const { apiFetch } = require("./scripts/live-api-client.cjs");

async function testGemini() {
  try {
    const response = await apiFetch(
      "/api/coach",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message:
            "Find the validation bug in my code. Give me a hint without revealing the complete solution.",

          activeFile: "UserService.java",

          challengeDescription:
            "Debug a Java REST API that incorrectly handles invalid user IDs.",

          files: {
            "UserService.java": `
public class UserService {
    public User findById(int id) {
        if (id < 0) {
            throw new IllegalArgumentException("Invalid ID");
        }
        return null;
    }
}
`,
          },
        }),
      }
    );

    const data = await response.json();
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${data.error || "API request failed"}`);

    console.log("Status:", response.status);
    if (typeof data.reply !== "string" || !data.reply.trim()) throw new Error("Missing coach reply");
    console.log("Response:", data);
  } catch (error) {
    console.error("Request failed:", error.message);
    process.exitCode = 1;
  }
}

testGemini();
