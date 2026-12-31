import { MAX_QUESTIONS } from "./interviewProtocol.js";

// Personal activity is descriptive, not signed or runtime-verified.
export function personalPracticeActivity(assessments = [], interviews = []) {
  const records = new Map();
  function add(kind, id, completedAt) {
    if (id === null || id === undefined || String(id).trim() === "" ||
        typeof completedAt !== "string" || !Number.isFinite(Date.parse(completedAt))) return;
    const key = kind + ":" + id;
    const previous = records.get(key);
    if (!previous || Date.parse(completedAt) > Date.parse(previous.completed_at)) {
      records.set(key, { kind, completed_at: completedAt });
    }
  }

  for (const row of Array.isArray(assessments) ? assessments : []) {
    if (row?.status !== "completed" ||
        (row.review_type ?? row.result?.evaluationType) !== "ai-static-review") continue;
    add("assessment", row.assessment_id, row.completed_at);
  }

  for (const row of Array.isArray(interviews) ? interviews : []) {
    const completed = row?.completion ?? row?.result?.completed;
    const total = row?.total_questions ?? row?.result?.totalQuestions;
    if ((row?.review_type ?? row?.result?.evaluationType) !== "ai-interview-review" ||
        ![true, "true"].includes(completed) ||
        Number(row.questions_count) !== MAX_QUESTIONS ||
        Number(total) !== MAX_QUESTIONS) continue;
    add("interview", row.id, row.completed_at);
  }

  return [...records.values()];
}
