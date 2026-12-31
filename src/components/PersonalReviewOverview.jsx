import { useEffect, useState } from "react";
import { Cloud, ArrowRight, Loader2, AlertCircle } from "lucide-react";
import { getCloudAssessmentSummaries } from "../lib/cloudProgress.js";
import { personalReviewAnalytics } from "../utils/personalReviews.js";

function displayScore(score) {
  return score === null || score === undefined ? "—" : score + "%";
}

export default function PersonalReviewOverview({ onOpenProgress }) {
  const [state, setState] = useState({ status: "loading", records: [] });
  useEffect(() => {
    let cancelled = false;
    getCloudAssessmentSummaries().then(records => {
      if (!cancelled) setState({ status: "ready", records });
    }).catch(() => {
      if (!cancelled) setState({ status: "error", records: [] });
    });
    return () => { cancelled = true; };
  }, []);
  const { total, average, latest } = personalReviewAnalytics(state.records);

  return (
    <section className="cl-personal-review" aria-label="Personal AI reviews">
      <div className="cl-personal-review-head">
        <div><h3>Personal AI reviews</h3><p>Cloud-saved practice submissions, separate from server-recorded activity and runtime tests.</p></div>
        <button type="button" onClick={onOpenProgress}>View progress<ArrowRight size={15} aria-hidden="true" /></button>
      </div>
      {state.status === "loading" ? (
        <p role="status" className="cl-personal-review-state"><Loader2 size={16} className="animate-spin" aria-hidden="true" />Loading personal reviews…</p>
      ) : state.status === "error" ? (
        <p role="alert" className="cl-personal-review-state"><AlertCircle size={16} aria-hidden="true" />Personal reviews could not be loaded. Use Refresh to try again.</p>
      ) : (
        <>
          <div className="cl-personal-review-stats">
            <div><span>Submitted reviews</span><strong>{total}</strong></div>
            <div><span>Average AI review</span><strong>{displayScore(average)}</strong></div>
            <div><span>Latest AI review</span><strong>{displayScore(latest?.score)}</strong></div>
          </div>
          {latest ? <div className="cl-personal-review-latest"><Cloud size={16} aria-hidden="true" /><span><strong>{latest.title}</strong><small>Saved to your cloud practice history{latest.language ? " · " + latest.language : ""}</small></span></div> : <p className="cl-personal-review-state">Submit an AI review to start your personal practice history.</p>}
        </>
      )}
    </section>
  );
}
