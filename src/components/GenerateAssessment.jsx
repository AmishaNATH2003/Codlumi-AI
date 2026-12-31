import { authenticatedFetch } from "../lib/authenticatedFetch.js";

import { useEffect, useId, useRef, useState } from "react";
import { generateVerifiedJava } from "../lib/verifiedGeneration";
const verifiedEnabled = import.meta.env.VITE_VERIFIED_GENERATION_ENABLED === "true";

import {
  Sparkles,
  Loader2,
  AlertCircle,
  Code2,
  ArrowRight,
  FileCode2,
  CheckCircle2,
  Coffee,
  Database,
  Atom,
} from "lucide-react";

const technologies = [
  { value: "java", label: "Java", detail: "Object-oriented debugging", Icon: Coffee },
  { value: "sql", label: "SQL", detail: "Queries and data logic", Icon: Database },
  { value: "react", label: "React", detail: "Components and frontend logic", Icon: Atom },
];

const difficulties = [
  { value: "beginner", label: "Beginner", level: 1 },
  { value: "intermediate", label: "Intermediate", level: 2 },
  { value: "advanced", label: "Advanced", level: 3 },
];

export default function GenerateAssessment({ onStart }) {
  const groupId = useId();
  const [technology, setTechnology] = useState("java");
  const [difficulty, setDifficulty] = useState("beginner");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [assessment, setAssessment] = useState(null);
  const [verifiedArtifact, setVerifiedArtifact] = useState(false);

  const controller = useRef(null);
  const [phase, setPhase] = useState("");
  const [jobId, setJobId] = useState(null);
  useEffect(() => () => controller.current?.abort(), []);
  const generateAssessment = async () => {
    if (controller.current) return;
    const current = new AbortController();
    controller.current = current;

    setLoading(true);
    setError("");
    setAssessment(null);
    setVerifiedArtifact(false);

    try {
      if (verifiedEnabled && technology === "java") {
        const generated = await generateVerifiedJava({difficulty, jobId, signal:current.signal, onStatus:({status,jobId:id})=>{if(!current.signal.aborted){setPhase(status);setJobId(id);}}});
        if (!current.signal.aborted) {setAssessment(generated);setVerifiedArtifact(true);setJobId(null);}
        return;
      }
      const response = await authenticatedFetch("/api/generate-assessment", {
        signal: current.signal,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          technology,
          difficulty,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to generate assessment."
        );
      }

      const generated = data.assessment;

      if (
        !generated ||
        typeof generated.title !== "string" ||
        !generated.files ||
        typeof generated.files !== "object" ||
        Array.isArray(generated.files) ||
        Object.keys(generated.files).length === 0 ||
        !Object.prototype.hasOwnProperty.call(
          generated.files,
          generated.startingFile
        )
      ) {
        throw new Error("Invalid assessment data received.");
      }

      if (!current.signal.aborted) {
        // Static AI content cannot claim the identity of a verified artifact.
        const staticAssessment = {...generated};
        delete staticAssessment.runtime;
        delete staticAssessment.id;
        setAssessment(staticAssessment);
        setVerifiedArtifact(false);
      }
    } catch (err) {
      if (!current.signal.aborted) setError(err.message || "Something went wrong.");
    } finally {
      if (controller.current === current) {controller.current = null;setLoading(false);setPhase("");}
    }
  };

  const startAssessment = () => {
    if (!assessment || typeof onStart !== "function") return;

    onStart({
      id: verifiedArtifact ? assessment.id : `ai-${Date.now()}`,
      verifiedArtifact,
      title: assessment.title,
      description: assessment.description,
      category: assessment.technology,
      difficulty: assessment.difficulty,
      generatedChallenge: assessment,
    });
  };

  const selectedTechnology = technologies.find(item => item.value === technology);
  const selectedDifficulty = difficulties.find(item => item.value === difficulty);
  const isVerified = verifiedEnabled && technology === "java";
  const isMissingEndpoint = error.includes("HTTP 404");
  const TechnologyIcon = selectedTechnology.Icon;

  return (
    <section className="cl-generator cl-generator-studio" aria-labelledby={groupId + "-title"}>
      <div className="cl-studio-header">
        <span className="cl-studio-header-icon" aria-hidden="true"><Sparkles size={22} /></span>
        <div>
          <h2 id={groupId + "-title"}>Generate assessment with AI</h2>
          <p>Build a debugging project around the skills you want to practice.</p>
        </div>
      </div>

      <div className="cl-studio-layout">
        <div className="cl-studio-options">
          <fieldset disabled={loading || Boolean(jobId)}>
            <legend>Technology</legend>
            <div className="cl-studio-technologies">
              {technologies.map(({ value, label, detail, Icon }) => (
                <label key={value} className="cl-studio-tech">
                  <input
                    type="radio"
                    name={groupId + "-technology"}
                    value={value}
                    aria-label={label}
                    checked={technology === value}
                    onChange={() => { setTechnology(value); setAssessment(null); setVerifiedArtifact(false); setError(""); }}
                  />
                  <span className={"cl-studio-tech-icon cl-studio-tech-" + value} aria-hidden="true"><Icon size={21} /></span>
                  <span className="cl-studio-option-copy"><strong>{label}</strong><small>{detail}</small></span>
                  <CheckCircle2 className="cl-studio-selected" size={19} aria-hidden="true" />
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={loading || Boolean(jobId)}>
            <legend>Difficulty</legend>
            <div className="cl-studio-difficulties">
              {difficulties.map(({ value, label, level }) => (
                <label key={value} className="cl-studio-difficulty">
                  <input
                    type="radio"
                    name={groupId + "-difficulty"}
                    value={value}
                    aria-label={label}
                    checked={difficulty === value}
                    onChange={() => { setDifficulty(value); setAssessment(null); setVerifiedArtifact(false); setError(""); }}
                  />
                  <span className="cl-studio-bars" aria-hidden="true">
                    {[1, 2, 3].map(bar => <i key={bar} className={bar <= level ? "is-filled" : ""} />)}
                  </span>
                  <strong>{label}</strong>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="cl-studio-preview">
          <div className="cl-studio-preview-top">
            <FileCode2 size={17} aria-hidden="true" />
            <h3>Project configuration</h3>
          </div>
          <div className="cl-studio-preview-hero">
            <span className={"cl-studio-preview-icon cl-studio-tech-" + technology} aria-hidden="true"><TechnologyIcon size={29} /></span>
            <div><strong>{selectedTechnology.label} project</strong><p>{selectedDifficulty.label} · Debugging</p></div>
          </div>
          <dl className="cl-studio-specs" aria-label="Selected configuration">
            <div><dt>Technology</dt><dd>{selectedTechnology.label}</dd></div>
            <div><dt>Difficulty</dt><dd>{selectedDifficulty.label}</dd></div>
            <div><dt>Review mode</dt><dd>{isVerified ? "Verified generation" : "AI static review"}</dd></div>
            <div><dt>Includes</dt><dd>Source code & tasks</dd></div>
          </dl>
          <button type="button" onClick={generateAssessment} disabled={loading} className="cl-studio-primary">
            {loading ? (
              <><Loader2 size={18} className="animate-spin" aria-hidden="true" />{phase === "running" ? "Generating and verifying project..." : phase === "queued" ? "Waiting for generation worker..." : "Generating your project..."}</>
            ) : (
              <><Sparkles size={17} aria-hidden="true" />{jobId ? "Resume generation status" : "Generate Assessment"}<ArrowRight size={17} aria-hidden="true" /></>
            )}
          </button>
          {loading && <p role="status" className="cl-studio-status">{phase === "queued" ? "Waiting for worker" : phase === "running" ? "Generating and verifying" : "Preparing your project"}</p>}
          {loading && isVerified && <button type="button" className="cl-studio-secondary" onClick={() => controller.current?.abort()}>Stop waiting</button>}
          {!loading && jobId && <button type="button" className="cl-studio-secondary" onClick={() => setJobId(null)}>Forget job (does not cancel generation)</button>}
        </div>
      </div>

      {error && (
        <div role="alert" className="cl-studio-error">
          <AlertCircle size={19} aria-hidden="true" />
          <div>
            <strong>{isMissingEndpoint ? "Generation service unavailable (HTTP 404)" : "Unable to generate assessment"}</strong>
            <p>{isMissingEndpoint ? (import.meta.env.DEV ? "The local API is not responding. Stop the frontend-only server and run npm run dev:full, then retry." : "The generation endpoint is unavailable. Please try again later.") : error}</p>
            {isMissingEndpoint && import.meta.env.DEV && <code>npm run dev:full</code>}
          </div>
        </div>
      )}

      {assessment && (
        <div className="cl-studio-result">
          <div className="cl-studio-result-status"><CheckCircle2 size={18} aria-hidden="true" />Assessment generated successfully</div>
          <h3>{assessment.title}</h3>
          <p>{assessment.description}</p>
          <div className="cl-studio-result-tags">
            <span>{assessment.technology || technology}</span>
            <span>{assessment.difficulty || difficulty}</span>
          </div>
          <div className="cl-studio-result-content">
            <div>
              <h4><FileCode2 size={17} aria-hidden="true" />Project Files</h4>
              <ul className="cl-studio-files">
                {Object.keys(assessment.files).map(filename => (
                  <li key={filename}><Code2 size={15} aria-hidden="true" /><span>{filename}</span></li>
                ))}
              </ul>
            </div>
            {Array.isArray(assessment.instructions) && assessment.instructions.length > 0 && (
              <div>
                <h4>Your Task</h4>
                <ul className="cl-studio-instructions">
                  {assessment.instructions.map((instruction, index) => <li key={index}>{instruction}</li>)}
                </ul>
              </div>
            )}
          </div>
          <button type="button" onClick={startAssessment} disabled={typeof onStart !== "function"} className="cl-studio-primary">
            <Code2 size={18} aria-hidden="true" />Start Assessment<ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}

      <p className="cl-studio-note">
        {isVerified ? "Verified Java generation is experimental. Review the generated project before relying on it." : "AI-generated projects may contain mistakes. Static AI review is available; compilation and automated runtime tests are not supported in this mode."}
      </p>
    </section>
  );
}
