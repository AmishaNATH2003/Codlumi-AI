const dimensions = [
  ["Correctness", "correctness", "Functional fixes"],
  ["Code quality", "codeQuality", "Readability and structure"],
  ["Requirements", "requirements", "Task coverage"],
];

export function getStaticReviewSummary(evaluation) {
  const metrics = dimensions.map(([label, key, detail]) => {
    const value = evaluation?.[key];
    const score = Number.isInteger(value) && value >= 0 && value <= 100 ? value : null;
    return { label, key, detail, score };
  });
  const overall = metrics.every(metric => metric.score !== null)
    ? Math.round(metrics.reduce((sum, metric) => sum + metric.score, 0) / metrics.length)
    : null;
  const list = key => Array.isArray(evaluation?.[key])
    ? evaluation[key].filter(item => typeof item === "string" && item.trim())
    : [];
  return {
    metrics, overall,
    summary: typeof evaluation?.summary === "string" ? evaluation.summary : "",
    strengths: list("strengths"),
    issues: list("issues"),
    improvements: list("improvements"),
  };
}
