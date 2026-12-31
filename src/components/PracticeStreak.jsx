import { useEffect, useRef, useState } from "react";
import { Flame, CalendarDays, ShieldCheck, CheckCircle2 } from "lucide-react";
import { getCloudAssessmentSummaries, getCloudInterviewSummaries, getCloudVerifiedActivity } from "../lib/cloudProgress.js";
import { calculateStreaks } from "../utils/streaks";
import { personalPracticeActivity } from "../utils/personalPractice.js";

const activityViews = [
  { value: "personal", label: "Personal practice" },
  { value: "verified", label: "Verified activity" },
];

function calendarDate(date) {
  return new Date(date + "T00:00:00Z");
}

export default function PracticeStreak() {
  const [mode, setMode] = useState("personal");
  const [state, setState] = useState({ loading: true });
  const [retry, setRetry] = useState(0);
  const calendarRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        let rows;
        if (mode === "personal") {
          const [assessments, interviews] = await Promise.all([
            getCloudAssessmentSummaries(), getCloudInterviewSummaries(),
          ]);
          rows = personalPracticeActivity(assessments, interviews);
        } else {
          rows = await getCloudVerifiedActivity();
        }
        if (!cancelled) setState({ rows });
      } catch {
        if (!cancelled) setState({ error: true });
      }
    }
    load();
    return () => { cancelled = true; };
  }, [mode, retry]);

  // On narrow displays, begin at the most recent dates instead of a year ago.
  useEffect(() => {
    if (state.rows && calendarRef.current) {
      calendarRef.current.scrollLeft = calendarRef.current.scrollWidth;
    }
  }, [state.rows]);

  const isPersonal = mode === "personal";
  const heading = isPersonal ? "Personal practice streak" : "Verified practice streak";
  const label = isPersonal ? "saved submissions" : "verified completions";
  const description = isPersonal
    ? "Cloud-saved AI coding reviews and completed five-question interviews."
    : "Server-recorded practice activity. Personal reviews are not counted here.";
  const streak = state.rows ? calculateStreaks(state.rows) : null;
  const weekday = streak ? calendarDate(streak.days[0].date).getUTCDay() : 0;
  const weeks = streak ? Math.ceil((streak.days.length + weekday) / 7) : 0;
  const monthLabels = streak ? streak.days.flatMap((day, i) => day.date.endsWith("-01")
    ? [{ date: day.date, week: Math.floor((i + weekday) / 7) + 1 }]
    : []) : [];
  const todayCount = streak?.week.at(-1)?.count || 0;

  return (
    <section className="cl-streak cl-activity-streak" aria-label={heading} aria-busy={state.loading || false}>
      <div className="cl-streak-top">
        <div className="cl-streak-heading">
          <span className="cl-streak-icon">{isPersonal ? <Flame size={21} aria-hidden="true"/> : <ShieldCheck size={21} aria-hidden="true"/>}</span>
          <div><h2>{heading}</h2><p>{description}</p></div>
        </div>
        <div className="cl-streak-switch" role="group" aria-label="Activity source">
          {activityViews.map(view => <button key={view.value} type="button" aria-pressed={mode === view.value} onClick={() => {
            if (mode !== view.value) { setState({ loading: true }); setMode(view.value); }
          }}>{view.label}</button>)}
        </div>
      </div>
      {state.loading ? <p role="status" className="cl-streak-state">Loading {isPersonal ? "personal" : "verified"} practice activity…</p> :
       state.error ? <div role="alert" className="cl-streak-state">Practice activity unavailable. <button type="button" className="cl-button-secondary" onClick={() => { setState({ loading: true }); setRetry(n => n + 1); }}>Retry</button></div> :
       streak && <>
        <div className="cl-streak-stats">
          {[["Current streak", streak.current], ["Longest streak", streak.longest], ["Active days", streak.activeDays]].map(([metric, value]) =>
            <div key={metric}><span>{metric}</span><strong>{value} <small>{value === 1 ? "day" : "days"}</small></strong></div>)}
        </div>
        <div className="cl-streak-week">
          {streak.week.map(day => <div key={day.date}>
            <span>{calendarDate(day.date).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" })}</span>
            <span className={day.count ? "done" : ""} data-today={day.date === streak.today || undefined} aria-label={day.date + ": " + day.count + " " + label}>{day.count ? "✓" : "·"}</span>
          </div>)}
        </div>
        <div className="cl-streak-calendar-heading">
          <div><h3><CalendarDays size={17} aria-hidden="true"/> Practice contributions</h3><p className="cl-muted text-xs">Last 365 days · Your local time zone</p></div>
          {todayCount > 0 && <span className="cl-streak-today"><CheckCircle2 size={15} aria-hidden="true"/> {todayCount} {todayCount === 1 ? "activity" : "activities"} today</span>}
        </div>
        <div ref={calendarRef} className="cl-heatmap-scroll" style={{ "--weeks": weeks }} tabIndex={0} aria-label="Annual activity calendar; scroll horizontally on narrow screens">
          <div className="cl-heatmap-months" aria-hidden="true">
            {monthLabels.map(month => <span key={month.date} style={{ gridColumn: month.week === weeks ? `${weeks - 1} / ${weeks + 1}` : `${month.week} / span 2`, justifySelf: month.week === weeks ? "end" : "start" }}>{calendarDate(month.date).toLocaleDateString("en", { month: "short", timeZone: "UTC" })}</span>)}
          </div>
          <div className="cl-heatmap" role="img" aria-label={`Annual calendar of ${label}. ${streak.days.filter(day => day.count > 0).length} active days in the past year.`}>
            {Array.from({ length: weekday }, (_, i) => <span key={"blank" + i} aria-hidden="true"/>)}
            {streak.days.map(day => <span key={day.date} data-level={Math.min(day.count, 4)} title={day.date + ": " + day.count + " " + label} />)}
          </div>
        </div>
        <div className="cl-heatmap-legend" aria-hidden="true">Less {[0, 1, 2, 3, 4].map(n => <span key={n} data-level={n}/>)} More</div>
        {!streak.activeDays && <p className="cl-streak-state">{isPersonal ? "Submit an AI coding review or finish an interview to begin your streak." : "Complete a server-verified assessment to begin your verified streak."}</p>}
        {isPersonal && <p className="cl-streak-footnote">Personal practice is not runtime verification. The calendar uses the latest saved review per assessment and completed interview records; earlier overwritten submissions are not available.</p>}
      </>}
    </section>
  );
}
