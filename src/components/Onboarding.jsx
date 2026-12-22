import { useState } from "react";
import { ArrowRight, ArrowLeft, CodeXml, Check } from "lucide-react";

const steps = [
  { title: "Where are you in your journey?", key: "experience", options: ["Student", "Aspiring developer", "Software engineer"] },
  { title: "What do you want to practice?", key: "technology", options: ["Java", "SQL", "React"] },
  { title: "What are you working toward?", key: "goal", options: ["Become job ready", "Build practical skills", "Prepare for interviews"] },
];

export default function Onboarding({ onFinish }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState("");
  const current = steps[step];
  function finish(value) {
    try { onFinish(value); } catch { setError("Could not save preferences. Check your browser storage and retry."); }
  }
  return (
    <main className="codlumi-dark cl-onboarding">
      <header className="cl-onboarding-header"><span className="flex items-center gap-2 font-semibold"><CodeXml size={26} /> Codlumi AI</span><button type="button" onClick={() => finish({ skipped: true })}>Skip setup</button></header>
      <div className="cl-setup-grid"><aside className="cl-setup-sidebar"><p className="cl-muted text-xs">GETTING STARTED</p><h2>Make it yours.</h2><p className="cl-muted text-sm">Set up your engineering workspace in three steps.</p><ol>{["Your experience","Practice focus","Career goals"].map((label,i)=><li key={label} aria-current={i===step?"step":undefined}><span>{i<step?<Check size={15}/>:String(i+1).padStart(2,"0")}</span><div>{label}<small>{i<step?"Completed":i===step?"In progress":"Upcoming"}</small></div></li>)}</ol></aside><section className="cl-onboarding-panel" aria-labelledby="onboarding-title">
        <p className="cl-muted text-xs">YOUR WORKSPACE · STEP {step + 1} OF 3</p>
        <div className="cl-onboarding-track" aria-hidden="true">{steps.map((s,i) => <span key={s.key} className={i <= step ? "active" : ""} />)}</div>
        <h1 id="onboarding-title">{current.title}</h1>
        <p className="cl-muted text-sm">Choose one option to personalize your practice.</p>
        <div role="group" aria-label={current.title} className="cl-onboarding-options">
          {current.options.map(option => <button type="button" key={option} aria-pressed={answers[current.key] === option} onClick={() => setAnswers(old => ({...old, [current.key]: option}))}><span>{option}</span>{answers[current.key] === option && <Check size={18}/>}</button>)}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="flex items-center justify-between gap-4">
          <button type="button" className="cl-button-secondary" disabled={step === 0} onClick={() => setStep(s => s - 1)}><ArrowLeft size={16}/> Back</button>
          <button type="button" className="cl-button" disabled={!answers[current.key]} onClick={() => step === 2 ? finish(answers) : setStep(s => s + 1)}>{step === 2 ? "Open dashboard" : "Continue"} <ArrowRight size={16}/></button>
        </div>
      </section></div>
    </main>
  );
}
