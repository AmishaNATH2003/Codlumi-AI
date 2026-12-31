import { AlertCircle, ArrowRight, CheckCircle2, ClipboardCheck, FileCode2, Lightbulb, Loader2, Sparkles } from "lucide-react";
import { getStaticReviewSummary } from "../utils/staticReview.js";

function FeedbackGroup({ title, items, empty, Icon, tone }) {
  return (
    <article className={"cl-review-feedback cl-review-" + tone}>
      <div className="cl-review-feedback-heading">
        <Icon size={18} aria-hidden="true" />
        <h4>{title}</h4>
        <span>{items.length}</span>
      </div>
      {items.length ? (
        <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
      ) : <p>{empty}</p>}
    </article>
  );
}

export default function EvaluationReport({
  evaluation, changedFiles, sourceChecks, submitted, saving, evaluating,
  onSubmit, onStartInterview, canStartInterview,
}) {
  const { metrics, overall, summary, strengths, issues, improvements } = getStaticReviewSummary(evaluation);
  const hasSourceChecks = Array.isArray(sourceChecks) && sourceChecks.length > 0;
  const matched = hasSourceChecks ? sourceChecks.filter(check => check.passed === true).length : 0;

  return (
    <section className="cl-evaluation-report cl-review-studio" aria-label="AI Code Evaluation Report">
      <header className="cl-review-header">
        <span className="cl-review-header-icon"><ClipboardCheck size={22} aria-hidden="true" /></span>
        <div>
          <h3>AI Code Evaluation Report</h3>
          <p>Static inspection of your submitted code</p>
        </div>
        <span className="cl-review-mode">Not runtime verified</span>
      </header>

      <div className="cl-review-overview">
        <div className="cl-review-overall">
          <div className="cl-review-ring" style={{ "--review-score": (overall ?? 0) + "%" }} aria-hidden="true">
            <div><strong>{overall === null ? "—" : overall + "%"}</strong><span>Overall</span></div>
          </div>
          <div className="cl-review-overall-copy">
            <h4>Overall AI score</h4>
            <p>Average of correctness, code quality and requirements.</p>
            <div className="cl-review-evidence"><FileCode2 size={14} aria-hidden="true" />{changedFiles} modified {changedFiles === 1 ? "file" : "files"}</div>
          </div>
          <span className="sr-only">Overall AI score: {overall === null ? "unavailable" : overall + "%"}</span>
        </div>
        <div className="cl-review-metrics">
          {metrics.map(({ key, label, detail, score }) => (
            <div key={key} className="cl-review-metric">
              <div className="cl-review-metric-label"><h4>{label}</h4><strong>{score === null ? "—" : score + "%"}</strong></div>
              <div className="cl-review-metric-track" aria-hidden="true"><span style={{ width: (score ?? 0) + "%" }} /></div>
              <p>{detail}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="cl-review-summary-box">
        <h4>Overall feedback</h4>
        <p>{summary || "No summary was returned."}</p>
      </div>

      {hasSourceChecks && (
        <div className="cl-review-source-count">
          <div><strong>Source-pattern checks</strong><span>{matched} of {sourceChecks.length} matched</span></div>
          <div className="cl-review-metric-track" aria-hidden="true"><span style={{ width: (matched / sourceChecks.length * 100) + "%" }} /></div>
          <p>These checks inspect source patterns, not executable test outcomes.</p>
        </div>
      )}

      <div className="cl-review-feedback-grid">
        <FeedbackGroup title="Issues found" items={issues} empty="The AI did not report any issues. This does not establish runtime correctness." Icon={AlertCircle} tone="issues" />
        <FeedbackGroup title="Suggested improvements" items={improvements} empty="No further improvements were suggested." Icon={Lightbulb} tone="improvements" />
        <FeedbackGroup title="Strengths" items={strengths} empty="No strengths were returned." Icon={CheckCircle2} tone="strengths" />
      </div>

      <div className="cl-review-disclaimer"><AlertCircle size={17} aria-hidden="true" /><p>AI scores are estimates from source inspection. This report does not compile or execute your code and cannot prove that tests pass.</p></div>

      <footer className="cl-review-footer">
        <div>
          {submitted ? <p className="cl-review-saved"><CheckCircle2 size={17} aria-hidden="true" />Assessment saved locally.</p> : <p>Submit to save this AI review to your practice history.</p>}
        </div>
        <div className="cl-review-footer-actions">
          <button type="button" className="cl-review-primary" onClick={onSubmit} disabled={submitted || evaluating || saving || overall === null}>
            {saving ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <CheckCircle2 size={17} aria-hidden="true" />}
            {saving ? "Saving..." : submitted ? "Assessment Submitted" : "Submit Assessment"}
          </button>
          {submitted && (
            <button type="button" className="cl-review-interview" onClick={onStartInterview} disabled={!canStartInterview || saving}>
              <Sparkles size={16} aria-hidden="true" />Start AI Interview<ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
