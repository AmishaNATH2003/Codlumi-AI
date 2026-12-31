import "./InterviewPractice.css";
import { authenticatedFetch } from "../lib/authenticatedFetch.js";

import { useEffect, useRef, useState } from "react";

import {
  Mic,
  Volume2,
  VolumeX,
  MicOff,
  Send,
  RotateCcw,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Loader2,
  Code2,
  FileUser,
  ArrowLeft,
  Upload,
  BriefcaseBusiness,
  FileText,
} from "lucide-react";

import { saveInterviewResult } from "../utils/interviewStorage";
import { saveCloudInterview } from "../lib/cloudProgress";
import { getAssessmentSession } from "../utils/assessmentSession";
import { getAssessmentResults } from "../utils/progressStorage";
import { parseResume } from "../utils/resumeParser";
import { challenges } from "../data/challenges";

import { buildSavedInterviewContext } from "../utils/interviewContext.js";
import { MAX_QUESTIONS, isInterviewQuestion, isInterviewFeedback } from "../utils/interviewProtocol.js";

const JOB_ROLES = [
  "Software Engineer",
  "Java Backend Developer",
  ".NET Developer",
  "AI Engineer",
  "Software Testing Engineer",
  "Frontend Developer",
  "Full Stack Developer",
  "Python Developer",
  "Data Analyst",
  "Machine Learning Engineer",
  "Other",
];

const INTERVIEW_TYPES = [
  {
    value: "technical",
    label: "Technical",
    description: "Skills, concepts and projects",
  },
  {
    value: "hr",
    label: "HR",
    description: "Behavioral and workplace questions",
  },
  {
    value: "mixed",
    label: "Mixed",
    description: "Technical and HR questions",
  },
];

// Existing Gemini interview API.
async function interviewRequest(payload) {
  const response = await authenticatedFetch("/api/interview", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error || `The AI interview service returned HTTP ${response.status}. Please retry.`
    );
  }

  if (!data || typeof data !== "object") {
    throw new Error("The AI interview service returned an invalid response. Please retry.");
  }
  return data;
}

// Use a submitted snapshot or the current account's saved draft.
function contextForSavedAssessment(item) {
  if (!item) return null;
  return buildSavedInterviewContext(
    item, item.generatedChallenge || challenges[item.id], getAssessmentResults()[item.id]
  );
}

// Retrieve assignments available for interview practice.
function availableAssessments() {
  const saved = getAssessmentSession();
  const progress = getAssessmentResults();
  const entries = [];

  if (
    saved?.id &&
    (saved.generatedChallenge || challenges[saved.id])
  ) {
    entries.push(saved);
  }

  for (const [id, result] of Object.entries(progress)) {
    if (!result?.title || (!challenges[id] && !(result.completed && result.submittedFiles && Object.keys(result.submittedFiles).length))) continue;

    const exists = entries.some(
      (item) => String(item.id) === String(id)
    );

    if (!exists) {
      entries.push({
        id,
        title: result.title,
      });
    }
  }

  return entries;
}

export default function InterviewPractice({
  assessment = null,
}) {
  // Interview mode selection.
  const [mode, setMode] = useState(
    assessment ? "assignment" : null
  );

  const [chosenContext, setChosenContext] =
    useState(assessment);

  const [savedAssignments] = useState(availableAssessments);
  const [chosenId, setChosenId] = useState("");

  // Resume information.
  const [resumeText, setResumeText] = useState("");
  const [resumeFileName, setResumeFileName] = useState("");
  const [parsingResume, setParsingResume] = useState(false);

  const [selectedRole, setSelectedRole] = useState(
    "Software Engineer"
  );

  const [customRole, setCustomRole] = useState("");

  const [interviewType, setInterviewType] =
    useState("technical");

  // Interview session states.
  const [currentQuestion, setCurrentQuestion] =
    useState("");

  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [listening, setListening] = useState(false);

  const [feedback, setFeedback] = useState(null);
  const [history, setHistory] = useState([]);

  const [nextQuestionText, setNextQuestionText] =
    useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [finished, setFinished] = useState(false);
  const [saved, setSaved] = useState(false);

  const [speaking, setSpeaking] = useState(false);
  const [experience, setExperience] = useState("guided");
  const [startedAt, setStartedAt] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [pausedAt, setPausedAt] = useState(null);
  const [confirmExit, setConfirmExit] = useState(false);
  useEffect(() => {
    if (!startedAt || finished || pausedAt) return;
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now()-startedAt)/1000)),1000);
    return () => window.clearInterval(timer);
  }, [startedAt, finished, pausedAt]);
  const [speechRate, setSpeechRate] = useState(0.95);
  const [autoNarrate, setAutoNarrate] = useState(false);
  const [voiceName, setVoiceName] = useState("");
  const [voices, setVoices] = useState([]);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const refresh = () => setVoices(synth.getVoices().filter(v => v.lang.toLowerCase().startsWith("en")));
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => synth.removeEventListener("voiceschanged", refresh);
  }, []);
  const speechRef = useRef(null);
  const recognitionRef = useRef(null);
  const transcriptRef = useRef("");
  const requestIdRef = useRef(0);

  const targetRole =
    selectedRole === "Other"
      ? customRole.trim()
      : selectedRole;

  const interviewContext = chosenContext || {
    mode: "assignment",
    title: "Software Engineering Interview",
    description: "General software engineering practice.",
    codeSummary: "",
  };

  // Invalidate callbacks before aborting on navigation.
  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      recognition?.abort();
      if (speechRef.current) { speechRef.current = null; window.speechSynthesis?.cancel(); }
    };
  }, []);

  const stopListening = () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    recognition?.abort();
    setListening(false);
  };

  const stopPlayback = () => {
    if (speechRef.current) { speechRef.current = null; window.speechSynthesis?.cancel(); }
    setSpeaking(false);
  };
  const playQuestion = (text = currentQuestion) => {
    if (recognitionRef.current || !text || finished) return;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { setError("Question playback is unavailable in this browser."); return; }
    stopPlayback();
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = speechRate;
    const voice = voices.find(v => v.voiceURI === voiceName);
    if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
    speechRef.current = utterance;
    const finish = () => { if (speechRef.current === utterance) { speechRef.current = null; setSpeaking(false); } };
    utterance.onend = finish;
    utterance.onerror = () => { if (speechRef.current === utterance) { finish(); setError("Question playback interrupted. You can read the question below."); } };
    setSpeaking(true);
    try { window.speechSynthesis.speak(utterance); } catch { finish(); setError("Unable to play question."); }
  };

  const startListening = () => {
    if (speechRef.current || recognitionRef.current || loading || feedback || !currentQuestion || finished) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Voice input is unavailable in this browser. You can type your answer.");
      return;
    }
    setError("");
    transcriptRef.current = answer.trim();
    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;
    const active = () => recognitionRef.current === recognition;
    recognition.onstart = () => { if (active()) setListening(true); };
    recognition.onresult = (event) => {
      if (!active()) return;
      const speech = Array.from(event.results, result => result[0].transcript).join(" ");
      setAnswer([transcriptRef.current,speech].filter(Boolean).join(" ").trim().slice(0,5000));
    };
    recognition.onerror = (event) => {
      if (!active()) return;
      recognitionRef.current = null;
      recognition.abort();
      setListening(false);
      setError(event.error === "not-allowed" ? "Microphone permission denied. Allow access or type your answer." : "Voice input interrupted. Try again or type your answer.");
    };
    recognition.onend = () => {
      if (!active()) return;
      recognitionRef.current = null;
      setListening(false);
    };
    try {
      setListening(true);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError("Unable to start speech recognition. Please try again.");
    }
  };

  // Select a saved assignment.
  const chooseSavedAssignment = (id) => {
    setChosenId(id);

    const item = savedAssignments.find(
      (entry) => String(entry.id) === id
    );

    const context = contextForSavedAssessment(item);
    setChosenContext(context);
    setError(id && !context ? "This project's code is unavailable. Open the assessment and save your solution first." : "");
  };

  // Return to interview mode selection.
  const returnToModes = () => {
    if (loading || currentQuestion) return;

    setMode(null);
    setChosenContext(null);
    setChosenId("");
    setError("");
    setNotice("");
  };

  // Parse a PDF or DOCX resume.
  const handleResumeUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");
    setNotice("");
    setResumeText("");
    setResumeFileName("");
    setChosenContext(null);
    setParsingResume(true);

    try {
      const result = await parseResume(file);

      setResumeText(result.text);
      setResumeFileName(result.fileName);

      if (result.truncated) {
        setNotice(
          "Resume extracted successfully. Only the first 12,000 characters will be used."
        );
      }
    } catch (err) {
      setError(
        err.message || "Unable to read the selected resume."
      );
    } finally {
      setParsingResume(false);
      event.target.value = "";
    }
  };

  // Prepare Gemini context for a resume interview.
  const prepareResumeInterview = () => {
    if (
      resumeText.trim().length < 50 ||
      !targetRole.trim()
    ) {
      setError(
        "Please upload a readable resume and choose your target job role."
      );
      return;
    }

    setChosenContext({
      mode: "resume",
      title: `${targetRole.trim()} Resume Interview`,
      description:
        `${interviewType} interview for ${targetRole.trim()}`,
      targetRole: targetRole.trim().slice(0, 120),
      interviewType,
      resumeText,
      codeSummary: "",
    });

    setError("");
  };

  // Start an assignment-based or resume-based interview.
  const startInterview = async () => {
    if (loading || parsingResume || !chosenContext) return;

    stopPlayback();
    stopListening();

    const requestId = ++requestIdRef.current;

    setLoading(true);
    setError("");
    setCurrentQuestion("");
    setQuestionIndex(0);
    setAnswer("");
    setFeedback(null);
    setHistory([]);
    setFinished(false);
    setSaved(false);
    setNextQuestionText(null);
    setNotice("");

    transcriptRef.current = "";

    try {
      const data = await interviewRequest({
        action: "start",
        questionNumber: 1,
        assessment: interviewContext,
      });

      if (requestId !== requestIdRef.current) return;

      if (!isInterviewQuestion(data?.question)) {
        throw new Error(
          "Gemini did not return a valid interview question."
        );
      }

      setPausedAt(null);
      setConfirmExit(false);
      setStartedAt(Date.now());
      setElapsed(0);
      setCurrentQuestion(data.question);
      if (autoNarrate) playQuestion(data.question);
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(
          err.message || "Unable to start interview."
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  // Submit the current answer to Gemini.
  const submitAnswer = async () => {
    if (
      loading ||
      feedback !== null ||
      !currentQuestion ||
      listening || speechRef.current || recognitionRef.current
    ) {
      return;
    }

    if (!answer.trim()) {
      setError("Please speak or type an answer first.");
      return;
    }

    const requestId = ++requestIdRef.current;
    const submittedAnswer = answer.trim();

    setLoading(true);
    setError("");

    try {
      const data = await interviewRequest({
        action: "answer",
        questionNumber: questionIndex + 1,
        assessment: interviewContext,
        question: currentQuestion,
        answer: submittedAnswer,
        history: history.map((item) => ({
          question: item.question,
          answer: item.answer,
        })),
      });

      if (requestId !== requestIdRef.current) return;

      if (!isInterviewFeedback(data, questionIndex + 1)) {
        throw new Error("The AI returned incomplete interview feedback. Your answer is preserved; please retry.");
      }

      const result = {
        question: currentQuestion,
        answer: submittedAnswer,
        score: data.score,
        feedback: data.feedback,
        guidance: data.feedback,
        strengths: Array.isArray(data.strengths)
          ? data.strengths
          : [],
        improvements: Array.isArray(data.improvements)
          ? data.improvements
          : [],
      };

      const updatedHistory = [...history, result];

      setFeedback(result);
      setHistory(updatedHistory);

      const interviewCompleted = updatedHistory.length === MAX_QUESTIONS;

      if (interviewCompleted) {
        setFinished(true);
        setNextQuestionText(null);

        let savedInterview;

        try {
          // Save interview answers and feedback locally.
          // Full resume text is not included.
          savedInterview = saveInterviewResult(
            updatedHistory,
            {
              id: interviewContext.id,
              title: interviewContext.title,
              mode: interviewContext.mode || "assignment",
              targetRole: interviewContext.targetRole || "",
              interviewType:
                interviewContext.interviewType || "technical",
            },
            MAX_QUESTIONS
          );

          setSaved(true);

          setNotice(
            "Interview saved locally. Syncing to Supabase..."
          );
        } catch (saveError) {
          setSaved(false);

          setError(
            saveError.message ||
              "Interview completed, but local saving failed."
          );
        }

        // Cloud saving is separate from local saving.
        if (savedInterview) {
          try {
            await saveCloudInterview(savedInterview);

            if (requestId !== requestIdRef.current) {
              return;
            }

            setNotice(
              "Interview saved to Supabase successfully."
            );
          } catch (cloudError) {
            console.error(
              "Interview cloud sync failed:",
              cloudError
            );

            if (requestId !== requestIdRef.current) {
              return;
            }

            setNotice(
              "Interview saved locally, but cloud sync failed: " +
                (cloudError.message || "Unknown error")
            );
          }
        }
      } else {
        if (experience === "simulation") {
          setCurrentQuestion(data.nextQuestion);
          setQuestionIndex(previous => previous + 1);
          setAnswer("");
          setFeedback(null);
          transcriptRef.current = "";
          if (autoNarrate) playQuestion(data.nextQuestion);
        } else {
          setNextQuestionText(data.nextQuestion);
        }
      }
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(
          err.message || "Unable to evaluate answer."
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  // Continue to the next interview question.
  const nextQuestion = () => {
    if (!nextQuestionText || loading) return;

    stopListening();

    setCurrentQuestion(nextQuestionText);
    if (autoNarrate) playQuestion(nextQuestionText);
    setNextQuestionText(null);
    setQuestionIndex((previous) => previous + 1);
    setAnswer("");
    setFeedback(null);
    setError("");

    transcriptRef.current = "";
  };

  // Restart interview while retaining the selected mode.
  const pauseInterview = () => {
    if (loading || finished || pausedAt) return;
    stopPlayback(); stopListening();
    setPausedAt(Date.now());
  };
  const resumeInterview = () => {
    if (!pausedAt) return;
    setStartedAt(previous => previous + Date.now() - pausedAt);
    setPausedAt(null);
  };
  useEffect(() => {
    if (!currentQuestion || finished) return;
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [currentQuestion, finished]);
  const restart = () => {
    setPausedAt(null);
    setConfirmExit(false);
    setStartedAt(null);
    setElapsed(0);
    requestIdRef.current += 1;
    stopListening();

    setCurrentQuestion("");
    setQuestionIndex(0);
    setAnswer("");
    setFeedback(null);
    setHistory([]);
    setNextQuestionText(null);
    setFinished(false);
    setSaved(false);
    setLoading(false);
    setError("");
    setNotice("");

    transcriptRef.current = "";
  };

  const averageScore = history.length
    ? Math.round(
        history.reduce(
          (sum, item) => sum + item.score,
          0
        ) / history.length
      )
    : 0;

  const bestAnswer = history.reduce((best, item, index) => !best || item.score > best.score ? { ...item, index } : best, null);
  const practiceAnswer = history.reduce((lowest, item, index) => !lowest || item.score < lowest.score ? { ...item, index } : lowest, null);

  return (
    <div className="cl-interview space-y-6">
      {/* PAGE HEADER */}
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-indigo-600">
          <Sparkles size={17} />
          WORKSPACE / AI INTERVIEW
        </p>

        <h2 className="mt-2 text-3xl font-bold">
          {finished ? "Your performance report" : currentQuestion ? "Your interview workspace" : "Prepare for your next opportunity."}
        </h2>

        <p className="mt-3 text-slate-600">
          Practice interviews based on your coding assignments
          or resume. Answer using your voice or keyboard.
        </p>
      </div>

      <details className="cl-voice-settings"><summary>Interviewer voice settings</summary><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">Speaking speed<select className="mt-2 block w-full rounded-lg border p-2" value={speechRate} onChange={e=>setSpeechRate(Number(e.target.value))}><option value={0.8}>Slow</option><option value={0.95}>Normal</option><option value={1.15}>Fast</option></select></label><label className="text-sm">Interviewer voice<select className="mt-2 block w-full rounded-lg border p-2" value={voiceName} onChange={e=>setVoiceName(e.target.value)}><option value="">Browser default</option>{voices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}</select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={autoNarrate} onChange={e=>setAutoNarrate(e.target.checked)}/> Automatically read new questions aloud</label></div><p className="mt-2 text-xs">Voice playback never enables the microphone.</p></details>
      {!currentQuestion && <fieldset disabled={loading} className="cl-voice-settings"><legend className="px-2 font-semibold">Practice experience</legend><div className="grid gap-3 sm:grid-cols-2">{[{value:"guided",title:"Guided Practice",description:"Review feedback after every answer."},{value:"simulation",title:"Real Interview Simulation",description:"Answer continuously. Review feedback at the end."}].map(option=><label key={option.value} className="rounded-xl border border-slate-200 p-4 cursor-pointer"><input type="radio" name="practice-experience" checked={experience===option.value} onChange={()=>setExperience(option.value)}/><strong className="ml-2">{option.title}</strong><p className="mt-2 text-sm text-slate-500">{option.description}</p></label>)}</div></fieldset>}
      {/* INTERVIEW MODE SELECTION */}
      {!currentQuestion && !mode && (
        <div className="cl-interview-modes grid gap-5 md:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setMode("assignment");
              setChosenContext(null);
              setError("");
            }}
            className="rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-indigo-400 hover:shadow-md"
          >
            <div className="mb-5 inline-flex rounded-xl bg-indigo-50 p-3 text-indigo-600">
              <Code2 size={26} />
            </div>

            <h3 className="text-xl font-bold">
              Assignment-Based Interview
            </h3>

            <p className="mt-3 text-sm leading-6 text-slate-600">
              Explain your code, debugging decisions,
              testing approach and technical solutions.
            </p>

            <div className="cl-interview-tags"><span>Code decisions</span><span>Debugging</span><span>Testing</span></div>
            <p className="mt-5 font-semibold text-indigo-700">
              Select an assignment →
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("resume");
              setChosenContext(null);
              setError("");
            }}
            className="rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-violet-400 hover:shadow-md"
          >
            <div className="mb-5 inline-flex rounded-xl bg-violet-50 p-3 text-violet-600">
              <FileUser size={26} />
            </div>

            <h3 className="text-xl font-bold">
              Resume-Based Interview
            </h3>

            <p className="mt-3 text-sm leading-6 text-slate-600">
              Upload your resume and practice role-specific
              technical, HR, or mixed interviews.
            </p>

            <div className="cl-interview-tags"><span>Technical</span><span>HR</span><span>Mixed</span></div>
            <p className="mt-5 font-semibold text-violet-700">
              Upload resume →
            </p>
          </button>
        </div>
      )}

      {/* ASSIGNMENT-BASED INTERVIEW */}
      {!currentQuestion && mode === "assignment" && (
        <section className="cl-interview-config rounded-2xl border border-slate-200 bg-white p-6">
          <button
            type="button"
            onClick={returnToModes}
            disabled={loading}
            className="mb-5 flex items-center gap-2 text-sm text-indigo-700 disabled:opacity-50"
          >
            <ArrowLeft size={16} />
            Change interview mode
          </button>

          <h3 className="text-xl font-bold">
            Assignment-Based Interview
          </h3>

          <p className="mt-2 text-sm text-slate-600">
            Select a saved project to practice explaining
            your implementation to an AI interviewer.
          </p>

          <div className="cl-interview-focus"><strong>Interview focus</strong><div className="cl-interview-tags">{["Implementation decisions","Debugging approach","Technical concepts","Testing trade-offs"].map(topic=><span key={topic}>{topic}</span>)}</div></div>
          {assessment &&
            chosenContext === assessment && (
              <div className="mt-5 rounded-xl bg-indigo-50 p-4">
                <p className="text-sm font-medium text-indigo-700">
                  Current project: {assessment.title}
                </p>
              </div>
            )}

          {savedAssignments.length > 0 && (
            <div className="mt-5">
              <label
                htmlFor="interview-assignment"
                className="mb-2 block text-sm font-semibold"
              >
                Select Assignment
              </label>

              <select
                id="interview-assignment"
                value={chosenId}
                disabled={loading}
                onChange={(event) =>
                  chooseSavedAssignment(event.target.value)
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
              >
                <option value="">
                  Choose a saved assignment
                </option>

                {savedAssignments.map((item) => (
                  <option
                    key={item.id}
                    value={String(item.id)}
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!chosenContext && (
            <p className="mt-4 text-sm text-amber-700">
              {savedAssignments.length
                ? "Select an assignment to begin."
                : "No saved assignments found. Complete an assessment first."}
            </p>
          )}

          {chosenContext && (
            <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
              <h4 className="font-semibold text-indigo-900">
                Ready for your interview
              </h4>

              <p className="mt-2 text-sm text-indigo-700">
                {chosenContext.title}
              </p>

              <p className="mt-1 text-sm text-indigo-700">
                {MAX_QUESTIONS} adaptive questions · {experience === "simulation" ? "Simulation" : "Guided practice"}
              </p>

              <p className="mt-2 text-sm text-slate-600">
                Code used: {({live:"Current editor files", submitted:"Submitted solution", draft:"Your saved draft", original:"Original project files"})[chosenContext.source] || "Selected project"}.
                Starting sends the selected project context to Codlumi AI and Google Gemini.
              </p>
              <button
                type="button"
                onClick={startInterview}
                disabled={loading}
                className="mt-5 flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2
                      size={18}
                      className="animate-spin"
                    />
                    Preparing interview...
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    Start AI Interview
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      )}

      {/* RESUME-BASED INTERVIEW */}
      {!currentQuestion && mode === "resume" && (
        <section className="cl-interview-config rounded-2xl border border-slate-200 bg-white p-6">
          <button
            type="button"
            onClick={returnToModes}
            disabled={loading || parsingResume}
            className="mb-5 flex items-center gap-2 text-sm text-indigo-700 disabled:opacity-50"
          >
            <ArrowLeft size={16} />
            Change interview mode
          </button>

          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-xl bg-violet-50 p-3 text-violet-600">
              <FileUser size={26} />
            </div>

            <div>
              <h3 className="text-xl font-bold">
                Resume-Based AI Interview
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Personalized with Gemini AI
              </p>
            </div>
          </div>

          <div className="space-y-6">
            {/* UPLOAD RESUME */}
            <div>
              <label
                htmlFor="resume-upload"
                className="mb-2 block text-sm font-semibold"
              >
                Upload your resume
              </label>

              <div className="cl-resume-upload rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 p-6 text-center">
                <Upload
                  size={28}
                  className="mx-auto text-indigo-600"
                />

                <p className="mt-3 text-sm font-medium">
                  Select a PDF or DOCX resume
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Maximum 5 MB. Text-based files only.
                </p>

                <input
                  id="resume-upload"
                  type="file"
                  accept=".pdf,.docx"
                  onChange={handleResumeUpload}
                  disabled={parsingResume || loading}
                  className="mt-4 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-4 file:py-2 file:font-semibold file:text-indigo-700"
                />
              </div>

              {parsingResume && (
                <p className="mt-3 flex items-center gap-2 text-sm text-indigo-700">
                  <Loader2
                    size={16}
                    className="animate-spin"
                  />
                  Extracting resume text...
                </p>
              )}

              {resumeFileName && !parsingResume && (
                <p className="mt-3 flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-700">
                  <CheckCircle2 size={18} />
                  Resume extracted: {resumeFileName}
                </p>
              )}
            </div>

            {/* TARGET JOB ROLE */}
            <div>
              <label
                htmlFor="target-role"
                className="mb-2 block text-sm font-semibold"
              >
                Target job role
              </label>

              <div className="relative">
                <BriefcaseBusiness
                  size={18}
                  className="absolute left-3 top-3 text-slate-400"
                />

                <select
                  id="target-role"
                  value={selectedRole}
                  onChange={(event) => {
                    setSelectedRole(event.target.value);
                    setChosenContext(null);
                  }}
                  className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm"
                >
                  {JOB_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>

              {selectedRole === "Other" && (
                <input
                  type="text"
                  value={customRole}
                  maxLength={120}
                  onChange={(event) => {
                    setCustomRole(event.target.value);
                    setChosenContext(null);
                  }}
                  placeholder="Enter your target job role"
                  className="mt-3 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500"
                />
              )}
            </div>

            {/* INTERVIEW TYPE */}
            <fieldset>
              <legend className="mb-3 text-sm font-semibold">
                Interview Type
              </legend>

              <div className="grid gap-3 sm:grid-cols-3">
                {INTERVIEW_TYPES.map((option) => (
                  <label
                    key={option.value}
                    className={`cursor-pointer rounded-xl border p-4 ${
                      interviewType === option.value
                        ? "border-indigo-500 bg-indigo-50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="interview-type"
                      value={option.value}
                      checked={interviewType === option.value}
                      onChange={() => {
                        setInterviewType(option.value);
                        setChosenContext(null);
                      }}
                      className="accent-indigo-600"
                    />

                    <span className="ml-2 text-sm font-semibold">
                      {option.label}
                    </span>

                    <p className="mt-2 text-xs text-slate-500">
                      {option.description}
                    </p>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* PRIVACY NOTICE */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start gap-3">
                <FileText
                  size={20}
                  className="shrink-0 text-slate-500"
                />

                <p className="text-xs leading-5 text-slate-600">
                  Your resume is parsed in this browser.
                  Starting an interview sends its extracted
                  text to the Codlumi AI API and Google Gemini
                  for personalized questions. The uploaded
                  resume is not permanently saved by this
                  prototype. Interview answers and scores
                  are saved locally and synced to Supabase
                  when an interview is completed. Avoid including
                  unnecessary sensitive data.
                </p>
              </div>
            </div>

            {/* PREPARE RESUME INTERVIEW */}
            {!chosenContext && (
              <button
                type="button"
                onClick={prepareResumeInterview}
                disabled={
                  parsingResume ||
                  loading ||
                  !resumeText.trim() ||
                  !targetRole.trim()
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
              >
                <Sparkles size={18} />
                Prepare Resume Interview
              </button>
            )}

            {/* START RESUME INTERVIEW */}
            {chosenContext?.mode === "resume" && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
                <h4 className="font-semibold text-indigo-900">
                  Ready for your interview
                </h4>

                <p className="mt-2 text-sm text-indigo-700">
                  Role: {targetRole}
                </p>

                <p className="mt-1 text-sm text-indigo-700">
                  Type: {interviewType.toUpperCase()}
                </p>

                <p className="mt-1 text-sm text-indigo-700">
                  {MAX_QUESTIONS} AI questions · {experience === "simulation" ? "Simulation" : "Guided practice"}
                </p>

                <button
                  type="button"
                  onClick={startInterview}
                  disabled={loading}
                  className="mt-5 flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2
                        size={18}
                        className="animate-spin"
                      />
                      Preparing interview...
                    </>
                  ) : (
                    <>
                      <Mic size={18} />
                      Start Resume Interview
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* CURRENT INTERVIEW QUESTION */}
      {currentQuestion && !finished && (
        <section className="cl-live-interview rounded-2xl border border-slate-200 bg-white p-6">
          <div className="cl-live-topbar flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-indigo-600">
              Question {questionIndex + 1} of {MAX_QUESTIONS}
            </span>

            <span className="text-sm tabular-nums" aria-label="Elapsed interview time">{Math.floor(elapsed/60)}:{String(elapsed%60).padStart(2,"0")}</span>
            <MessageSquare
              size={20}
              className="text-indigo-600"
            />
          </div>

          <p className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500">
            {mode === "resume"
              ? `${interviewType} resume interview`
              : "Assignment-based interview"}
          </p>

          <div className="mt-3 flex flex-wrap gap-3"><button type="button" disabled={loading} onClick={pausedAt ? resumeInterview : pauseInterview} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">{pausedAt ? "Resume interview" : "Pause interview"}</button><button type="button" disabled={loading} onClick={()=>{pauseInterview();setConfirmExit(true);}} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">End interview</button></div>
          {confirmExit && <div role="alert" className="mt-3 rounded-xl border border-slate-200 p-4"><p>End this interview? Unfinished practice will not be saved.</p><div className="mt-3 flex gap-3"><button type="button" onClick={restart} className="cl-interview-primary">End interview</button><button type="button" onClick={()=>setConfirmExit(false)} className="rounded-lg border border-slate-200 px-4">Keep practicing</button></div></div>}
          {pausedAt && <p role="status" className="mt-3">Interview paused. Resume when you are ready.</p>}
          <fieldset disabled={Boolean(pausedAt)} className="min-w-0">
          <div className="cl-interview-progress" aria-label={`Question ${questionIndex + 1} of ${MAX_QUESTIONS}`}>{Array.from({length:MAX_QUESTIONS},(_,i)=><span key={i} className={i<=questionIndex?"active":""}/>)}</div>
          <div className="cl-interviewer"><div className={`cl-interviewer-orb ${speaking || listening ? "cl-voice-active" : ""}`} aria-hidden="true"><span className="cl-orb-wave">{[12,22,34,19,30,14,8].map((height,i)=><i key={i} style={{height}}/>)}</span></div><strong>Codlumi Interviewer</strong>{(speaking || listening) && <div className="cl-voice-bars" aria-hidden="true">{Array.from({length:7},(_,i)=><span key={i} style={{animationDelay:`${i*100}ms`}}/>)}</div>}<span>{loading ? "Evaluating your answer" : speaking ? "Reading question aloud" : listening ? "Voice input active or connecting" : "Microphone off"}</span></div>
          <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" disabled={loading || listening} onClick={speaking ? stopPlayback : () => playQuestion()} className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm disabled:opacity-50">{speaking ? <VolumeX size={18}/> : <Volume2 size={18}/>} {speaking ? "Stop playback" : "Read question aloud"}</button><span role="status" className="text-sm">{speaking ? "Interviewer speaking" : loading ? "Evaluating" : listening ? "Listening / connecting" : "Ready"}</span></div>
          <div className="cl-interview-question"><p>INTERVIEWER</p><h3>{currentQuestion}</h3></div><div className="cl-response-heading"><strong>Your response</strong><span>{listening ? "Voice input active" : "Type or use microphone"}</span></div>

          {/* ANSWER INPUT */}
          <textarea
            value={answer}
            onChange={(event) =>
              setAnswer(event.target.value)
            }
            aria-label="Interview answer"
            maxLength={5000}
            placeholder="Speak or type your explanation here..."
            disabled={feedback !== null || loading || listening}
            className="cl-interview-transcript mt-6 min-h-40 w-full rounded-xl border border-slate-200 p-4 text-sm outline-none focus:border-indigo-500 disabled:bg-slate-50"
          />

          <p role="status" aria-live="polite" className="mt-2 text-sm">{listening ? "Voice input active or connecting — stop speaking to edit your answer." : "Microphone off. Start Speaking to enable voice input."}</p>
          <p className="text-right text-xs" aria-live="off">{answer.trim() ? answer.trim().split(/\s+/).length : 0} words · {answer.length}/5000 characters</p>
          {/* MICROPHONE AND SUBMIT */}
          {!feedback && (
            <div className="cl-live-controls mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={
                  listening
                    ? stopListening
                    : startListening
                }
                disabled={loading || speaking}
                className={`flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-60 ${
                  listening
                    ? "bg-red-500"
                    : "bg-indigo-600"
                }`}
              >
                {listening ? (
                  <MicOff size={17} />
                ) : (
                  <Mic size={17} />
                )}

                {listening
                  ? "Stop Speaking"
                  : "Start Speaking"}
              </button>

              <button
                type="button"
                onClick={submitAnswer}
                disabled={
                  loading ||
                  listening || speaking ||
                  !answer.trim()
                }
                className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-sm font-semibold text-indigo-700 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2
                    size={17}
                    className="animate-spin"
                  />
                ) : (
                  <Send size={17} />
                )}

                {loading
                  ? "Gemini is evaluating..."
                  : "Submit Answer"}
              </button>
            </div>
          )}

          {/* AI FEEDBACK */}
          {feedback && (
            <div className="mt-6 rounded-xl bg-indigo-50 p-5">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  size={20}
                  className="text-indigo-600"
                />

                <h4 className="font-semibold">
                  AI Interview Feedback
                </h4>
              </div>

              <p className="mt-4 text-3xl font-bold text-indigo-700">
                {feedback.score}%
              </p>

              <p className="mt-1 text-xs text-slate-500">
                AI-estimated answer score
              </p>

              <p className="mt-4 text-sm leading-6 text-slate-700">
                {feedback.feedback}
              </p>

              {/* STRENGTHS */}
              {feedback.strengths.length > 0 && (
                <div className="mt-5">
                  <h5 className="font-semibold text-green-700">
                    Strengths
                  </h5>

                  <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-700">
                    {feedback.strengths.map(
                      (item, index) => (
                        <li key={index}>{item}</li>
                      )
                    )}
                  </ul>
                </div>
              )}

              {/* IMPROVEMENTS */}
              {feedback.improvements.length > 0 && (
                <div className="mt-5">
                  <h5 className="font-semibold text-indigo-700">
                    Areas to Improve
                  </h5>

                  <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-700">
                    {feedback.improvements.map(
                      (item, index) => (
                        <li key={index}>{item}</li>
                      )
                    )}
                  </ul>
                </div>
              )}

              {/* NEXT QUESTION OR FINISH */}
              <div className="mt-6">
                {!finished ? (
                  <button
                    type="button"
                    onClick={nextQuestion}
                    className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white"
                  >
                    Next AI Question
                  </button>
                ) : (
                  <div className="space-y-3">
                    <p className="font-medium text-green-700">
                      Interview completed!
                    </p>

                    {saved && (
                      <p className="text-sm text-green-700">
                        Your interview result was saved.
                        View it under My Progress.
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={restart}
                      className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white"
                    >
                      <RotateCcw size={17} />
                      New Interview
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
          </fieldset>
        </section>
      )}

      {/* CLOUD SYNC NOTICES */}
      {notice && (
        <p
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-4 text-sm ${
            notice.includes("successfully")
              ? "border-green-200 bg-green-50 text-green-700"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          {notice}
        </p>
      )}

      {/* ERROR MESSAGE */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {/* INTERVIEW SUMMARY */}
      {history.length > 0 && (experience === "guided" || finished) && (
        <section className="cl-interview-report rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="font-semibold">{finished ? "Interview performance report" : "Interview Summary"}</h3>
          {finished && (
            <>
              <div className="cl-report-score">
                <div className="cl-score-ring" style={{"--score": `${averageScore}%`}} aria-label={`Average AI answer score ${averageScore} out of 100`}>
                  <strong>{averageScore}</strong><span>OUT OF 100</span>
                </div>
                <div>
                  <h3>Interview complete</h3>
                  <p>AI-estimated answer quality · {experience === "simulation" ? "Simulation" : "Guided practice"}</p>
                  <p className="text-sm">Duration: {Math.floor(elapsed / 60)}m {elapsed % 60}s</p>
                  <button type="button" onClick={restart} className="cl-interview-primary">Practice again →</button>
                </div>
              </div>
              <div className="cl-interview-insights">
                <div><span>Questions answered</span><strong>{history.length}/{MAX_QUESTIONS}</strong><progress max={MAX_QUESTIONS} value={history.length} aria-label="Questions answered"/></div>
                <div><span>Highest answer score</span><strong>{bestAnswer.score}%</strong><small>Question {bestAnswer.index + 1}</small></div>
                <div><span>Answer to revisit</span><strong>{practiceAnswer.score}%</strong><small>Question {practiceAnswer.index + 1}</small></div>
              </div>
              <p className="cl-interview-score-note">Scores reflect AI feedback on your answers, not a hiring decision or verified technical assessment.</p>
            </>
          )}
          {!finished && <p className="mt-3 text-sm text-slate-600">Questions answered: {history.length}/{MAX_QUESTIONS} · Average AI answer score: {averageScore}%</p>}

          <div className="cl-interview-review-list mt-5 space-y-3">
            {history.map((item, index) => (
              <div
                key={index}
                className="cl-interview-review-item rounded-xl border border-slate-100 p-4"
              >
                <p className="text-xs text-slate-500">
                  Question {index + 1}
                </p>

                <p className="mt-2 text-sm font-medium">
                  {item.question}
                </p>

                <p className="mt-2 text-sm font-semibold text-indigo-700">AI Score: {item.score}%</p>
                <progress className="cl-score-progress" max={100} value={item.score} aria-label={`Question ${index+1} score`}/>
                {finished && <div className="mt-3 space-y-2 text-sm"><details className="cl-answer-review"><summary>Your answer</summary><p className="mt-2 whitespace-pre-wrap">{item.answer || "Answer text unavailable."}</p></details><p>{item.feedback}</p>{item.strengths?.length>0 && <p><strong>Strengths:</strong> {item.strengths.join(" · ")}</p>}{item.improvements?.length>0 && <p><strong>Improve:</strong> {item.improvements.join(" · ")}</p>}</div>}
              </div>
            ))}
          </div>

          {finished && saved && (
            <p className="mt-4 text-sm font-medium text-green-700">
              Interview results saved successfully.
              Open My Progress to view your report.
            </p>
          )}

          {finished && !saved && (
            <p className="mt-4 text-sm text-red-600">
              Your interview finished, but its results
              could not be saved.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
