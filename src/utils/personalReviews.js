export function recordedScore(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const score = Number(value);
  return Number.isFinite(score) && score >= 0 && score <= 100 ? score : null;
}

export function personalReviewAnalytics(records) {
  const byId = new Map();
  for (const row of Array.isArray(records) ? records : []) {
    if (!row || typeof row !== "object") continue;
    const id = row.assessment_id ?? row.assessmentId;
    const reviewType = row.review_type ?? row.evaluationType ?? row.result?.evaluationType;
    if (reviewType !== "ai-static-review" || !(row.status === "completed" || row.completed === true) || id === undefined || id === null || String(id).trim() === "") continue;
    const completedAt = row.completed_at ?? row.completedAt ?? null;
    const parsed = Date.parse(completedAt);
    const timestamp = Number.isFinite(parsed) ? parsed : -Infinity;
    const review = {
      id: String(id), title: typeof row.title === "string" && row.title ? row.title : "Coding assessment",
      language: row.language || row.result?.language || null,
      score: recordedScore(row.score), completedAt, timestamp,
    };
    const existing = byId.get(review.id);
    if (!existing || review.timestamp >= existing.timestamp) byId.set(review.id, review);
  }
  const reviews = [...byId.values()].sort((a, b) => b.timestamp - a.timestamp);
  const scored = reviews.filter(review => review.score !== null);
  return {
    total: reviews.length,
    latest: reviews[0] || null,
    average: scored.length ? Math.round(scored.reduce((sum, review) => sum + review.score, 0) / scored.length) : null,
    scored,
  };
}
