import { authenticatedFetch } from "../lib/authenticatedFetch.js";

import { useEffect, useRef, useState } from "react";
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
} from "lucide-react";

export default function GenerateAssessment({ onStart }) {
  const [technology, setTechnology] = useState("java");
  const [difficulty, setDifficulty] = useState("beginner");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [assessment, setAssessment] = useState(null);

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

    try {
      if (verifiedEnabled && technology === "java") {
        const generated = await generateVerifiedJava({difficulty, jobId, signal:current.signal, onStatus:({status,jobId:id})=>{if(!current.signal.aborted){setPhase(status);setJobId(id);}}});
        if (!current.signal.aborted) {setAssessment(generated);setJobId(null);}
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

      if (!current.signal.aborted) setAssessment(generated);
    } catch (err) {
      if (!current.signal.aborted) setError(err.message || "Something went wrong.");
    } finally {
      if (controller.current === current) {controller.current = null;setLoading(false);setPhase("");}
    }
  };

  const startAssessment = () => {
    if (!assessment || typeof onStart !== "function") return;

    onStart({
      id: assessment.runtime === "java21" ? assessment.id : `ai-${Date.now()}`,
      title: assessment.title,
      description: assessment.description,
      category: assessment.technology,
      difficulty: assessment.difficulty,
      generatedChallenge: assessment,
    });
  };

  return (
    <section className="cl-generator rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-indigo-600 p-3 text-white">
          <Sparkles size={22} />
        </div>

        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Generate assessment with AI
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Practice with personalized debugging projects.
          </p>
        </div>
      </div>

      <div className="cl-generator-config">
        <fieldset disabled={loading || Boolean(jobId)}>
          <legend>01 · Choose technology</legend>
          <div className="cl-generator-choices">{[["java","Java","Object-oriented projects"],["sql","SQL","Database queries"],["react","React","Frontend applications"]].map(([value,label,detail])=><label key={value} className="cl-generator-choice"><input type="radio" name="assessment-technology" value={value} checked={technology===value} onChange={()=>{setTechnology(value);setAssessment(null);setError("");}}/><span><strong>{label}</strong><small>{detail}</small></span></label>)}</div>
        </fieldset>
        <fieldset disabled={loading || Boolean(jobId)}>
          <legend>02 · Choose difficulty</legend>
          <div className="cl-generator-choices">{[["beginner","Beginner"],["intermediate","Intermediate"],["advanced","Advanced"]].map(([value,label])=><label key={value} className="cl-generator-choice"><input type="radio" name="assessment-difficulty" value={value} checked={difficulty===value} onChange={()=>{setDifficulty(value);setAssessment(null);setError("");}}/><span><strong>{label}</strong></span></label>)}</div>
        </fieldset>
        <div className="cl-generator-summary"><FileCode2 size={20}/><div><strong>Project configuration</strong><p>{technology.toUpperCase()} · {difficulty} · {verifiedEnabled && technology==="java"?"Verified generation":"AI static review"}</p></div></div>
      </div>

      <button
        type="button"
        onClick={generateAssessment}
        disabled={loading}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            {phase === "running" ? "Generating and verifying project..." : phase === "queued" ? "Waiting for generation worker..." : "Generating your project..."}
          </>
        ) : (
          <>
            {jobId ? "Resume generation status" : "Generate Assessment"}
          </>
        )}
      </button>

      {loading && <p role="status" className="cl-generator-status"> {phase === "queued" ? "Waiting for worker" : phase === "running" ? "Generating and verifying" : "Preparing your project"} </p>}
      {loading && verifiedEnabled && technology === "java" && <button type="button" className="cl-button-secondary mt-3" onClick={()=>controller.current?.abort()}>Stop waiting</button>}
      {!loading && jobId && <button type="button" className="cl-button-secondary mt-3" onClick={()=>setJobId(null)}>Forget job (does not cancel generation)</button>}
      {error && (
        <p
          role="alert"
          className="mt-4 flex items-center gap-2 text-sm text-red-600"
        >
          <AlertCircle size={17} />
          {error}
        </p>
      )}

      {assessment && (
        <div className="cl-generator-result mt-6 rounded-2xl border border-indigo-200 bg-indigo-50 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-indigo-700">
            <CheckCircle2 size={18} />
            Assessment generated successfully
          </div>

          <h3 className="mt-4 text-xl font-bold text-slate-900">
            {assessment.title}
          </h3>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            {assessment.description}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-lg bg-white px-3 py-1 text-xs font-medium uppercase text-indigo-700">
              {assessment.technology || technology}
            </span>

            <span className="rounded-lg bg-white px-3 py-1 text-xs font-medium capitalize text-indigo-700">
              {assessment.difficulty || difficulty}
            </span>
          </div>

          <div className="mt-5">
            <div className="mb-3 flex items-center gap-2">
              <FileCode2 size={17} className="text-indigo-600" />

              <h4 className="font-semibold text-slate-900">
                Project Files
              </h4>
            </div>

            <div className="space-y-2">
              {Object.keys(assessment.files).map((filename) => (
                <div
                  key={filename}
                  className="flex items-center gap-2 rounded-lg border border-indigo-100 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <Code2 size={15} className="text-indigo-600" />
                  <span className="break-all">{filename}</span>
                </div>
              ))}
            </div>
          </div>

          {Array.isArray(assessment.instructions) &&
            assessment.instructions.length > 0 && (
              <div className="mt-5">
                <h4 className="font-semibold text-slate-900">
                  Your Task
                </h4>

                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                  {assessment.instructions.map((instruction, index) => (
                    <li key={index}>{instruction}</li>
                  ))}
                </ul>
              </div>
            )}

          <button
            type="button"
            onClick={startAssessment}
            disabled={typeof onStart !== "function"}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Code2 size={18} />
            Start Assessment
            <ArrowRight size={17} />
          </button>
        </div>
      )}

      <p className="mt-4 text-xs text-slate-500">
        AI-generated projects may contain mistakes.
        AI code review is available, but compilation and
        automated runtime tests are not yet supported.
      </p>
    </section>
  );
}
