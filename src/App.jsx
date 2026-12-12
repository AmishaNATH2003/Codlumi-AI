
import { useEffect, useState } from "react";

import AssessmentWorkspace from "./components/AssessmentWorkspace";
import ProgressDashboard from "./components/ProgressDashboard";
import InterviewPractice from "./components/InterviewPractice";
import GenerateAssessment from "./components/GenerateAssessment";
import DeveloperProfile from "./components/DeveloperProfile";
import ProfileHeader from "./components/ProfileHeader";
import AccountSettings from "./components/AccountSettings";

import { challenges } from "./data/challenges";
import { getCloudAssessments } from "./lib/cloudProgress";
import { getAssessmentResults } from "./utils/progressStorage";

import {
  saveAssessmentSession,
  getAssessmentSession,
} from "./utils/assessmentSession";

import { readUserStorage } from "./utils/userStorage";

import {
  LayoutDashboard,
  Code2,
  Mic,
  BarChart3,
  Settings,
  ArrowRight,
  Clock3,
  CheckCircle2,
  Menu,
  X,
  Sparkles,
  UserRound,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

// PREDEFINED ASSESSMENTS
const assessments = [
  {
    id: 1,
    title: "Debug a Java REST API",
    category: "Backend Development",
    description:
      "Investigate a broken API, fix validation bugs and verify responses.",
    difficulty: "Beginner",
    duration: "45 min",
  },
  {
    id: 2,
    title: "Fix a SQL Query",
    category: "Database",
    description:
      "Find incorrect joins and filtering logic in an employee database.",
    difficulty: "Intermediate",
    duration: "30 min",
  },
  {
    id: 3,
    title: "Frontend API Integration",
    category: "Frontend",
    description:
      "Repair an incomplete React application with API integration issues.",
    difficulty: "Intermediate",
    duration: "60 min",
  },
];

// SIDEBAR NAVIGATION
const navigation = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Assessments", icon: Code2 },
  { label: "Interview Practice", icon: Mic },
  { label: "My Progress", icon: BarChart3 },
  { label: "My Profile", icon: UserRound },
  { label: "Settings", icon: Settings },
];

// CREATE INTERVIEW CONTEXT USING ACCOUNT-SPECIFIC DRAFTS
function buildInterviewContext(assessment) {
  if (!assessment) return null;

  const challenge =
    assessment.generatedChallenge ||
    challenges[assessment.id];

  if (!challenge) return null;

  const originalFiles = {
    ...(challenge.files || {}),
  };

  const files = { ...originalFiles };

  // Never use the old shared localStorage draft.
  const savedDraft = readUserStorage(
    `draft:${assessment.id}`,
    null
  );

  if (
    savedDraft &&
    typeof savedDraft === "object" &&
    !Array.isArray(savedDraft)
  ) {
    for (const filename of Object.keys(originalFiles)) {
      if (typeof savedDraft[filename] === "string") {
        files[filename] = savedDraft[filename];
      }
    }
  }

  return {
    title: assessment.title,
    description: [
      challenge.description ||
        assessment.description ||
        "",
      ...(challenge.instructions || []),
    ].join("\n"),

    codeSummary: Object.entries(files)
      .map(
        ([filename, code]) =>
          `File: ${filename}\n${code}`
      )
      .join("\n\n")
      .slice(0, 10000),
  };
}

export default function App() {
  const [activePage, setActivePage] =
    useState("Dashboard");

  const [sidebarOpen, setSidebarOpen] =
    useState(false);

  // Restore this user's assessment session.
  const [selectedAssessment, setSelectedAssessment] =
    useState(() => getAssessmentSession());

  const [interviewAssessment, setInterviewAssessment] =
    useState(() =>
      buildInterviewContext(getAssessmentSession())
    );

  // Local progress remains useful for restoring
  // submitted workspace state.
  const [progress, setProgress] =
    useState(() => getAssessmentResults());

  // Dashboard statistics now come from Supabase.
  const [cloudAssessments, setCloudAssessments] =
    useState([]);

  const [cloudStatus, setCloudStatus] =
    useState("loading");

  const [cloudError, setCloudError] =
    useState("");

  const [cloudRefreshCount, setCloudRefreshCount] =
    useState(0);

  // Fetch cloud assessment statistics whenever
  // Dashboard opens or the refresh button is clicked.
  useEffect(() => {
    if (activePage !== "Dashboard") return;

    let cancelled = false;

    async function loadDashboardStats() {
      try {
        const rows = await getCloudAssessments();

        if (cancelled) return;

        setCloudAssessments(
          Array.isArray(rows) ? rows : []
        );
        setCloudError("");
        setCloudStatus("ready");
      } catch (error) {
        if (cancelled) return;

        console.error(
          "Unable to load Dashboard statistics:",
          error
        );

        setCloudError(
          error.message ||
            "Could not load your cloud statistics."
        );

        setCloudStatus("error");
      }
    }

    loadDashboardStats();

    return () => {
      cancelled = true;
    };
  }, [activePage, cloudRefreshCount]);

  const savedAssessment = getAssessmentSession();

  // Statistics are calculated exclusively from
  // the signed-in user's cloud assessment rows.
  const completedCount = cloudAssessments.filter(
    (row) => row.status === "completed"
  ).length;

  const attemptsCount = cloudAssessments.length;

  const savedAssessmentResult = savedAssessment
    ? progress[savedAssessment.id]
    : null;

  const hasSubmittedAssessment = Boolean(
    savedAssessmentResult?.completed &&
      savedAssessmentResult?.evaluationType ===
        "ai-static-review"
  );

  const refreshProgress = () => {
    setProgress(getAssessmentResults());
  };

  const refreshCloudDashboard = () => {
    setCloudStatus("loading");
    setCloudError("");

    setCloudRefreshCount(
      (previous) => previous + 1
    );
  };

  // SIDEBAR NAVIGATION
  const choosePage = (page) => {
    refreshProgress();

    if (page === "Dashboard") {
      refreshCloudDashboard();
    }

    setActivePage(page);
    setSidebarOpen(false);

    if (page === "Interview Practice") {
      setInterviewAssessment(null);
    }
  };

  // OPEN ASSESSMENT
  const openAssessment = (assessment) => {
    if (!assessment?.id) return;

    saveAssessmentSession(assessment);

    setSelectedAssessment(assessment);
    setActivePage("Assessments");
    setSidebarOpen(false);

    setInterviewAssessment(
      buildInterviewContext(assessment)
    );
  };

  // START INTERVIEW FROM ASSESSMENT WORKSPACE
  const startProjectInterview = (context) => {
    setInterviewAssessment(context);
    setActivePage("Interview Practice");
    setSidebarOpen(false);
  };

  // START INTERVIEW FROM SAVED ASSESSMENT
  const startSavedInterview = () => {
    const previous = getAssessmentSession();

    if (!previous) return;

    setInterviewAssessment(
      buildInterviewContext(previous)
    );

    setActivePage("Interview Practice");
    setSidebarOpen(false);
  };

  // CLOSE WORKSPACE WITHOUT DELETING ITS DRAFT
  const closeAssessment = () => {
    refreshProgress();

    setSelectedAssessment(null);
    setActivePage("Assessments");
    setSidebarOpen(false);
  };

  // DASHBOARD DISPLAY VALUES
  const completedDisplay =
    cloudStatus === "loading"
      ? "..."
      : cloudStatus === "error"
        ? "—"
        : completedCount;

  const attemptsDisplay =
    cloudStatus === "loading"
      ? "..."
      : cloudStatus === "error"
        ? "—"
        : attemptsCount;

  return (
    <div className="codlumi-dark min-h-screen bg-codlumi-bg text-codlumi-text">
      <div className="flex min-h-screen">
        {/* MOBILE SIDEBAR OVERLAY */}
        {sidebarOpen && (
          <button
            type="button"
            className="fixed inset-0 z-20 bg-black/40 md:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation overlay"
          />
        )}

        {/* SIDEBAR */}
        <aside
          className={`fixed inset-y-0 left-0 z-30 w-60 codlumi-sidebar
            transform border-r border-codlumi-border bg-codlumi-surface
            transition-transform md:sticky md:top-0 md:h-screen md:shrink-0 md:translate-x-0
            ${
              sidebarOpen
                ? "translate-x-0"
                : "-translate-x-full"
            }`}
        >
          {/* LOGO */}
          <div className="flex items-center justify-between border-b border-codlumi-border px-5 py-5">
            <div className="flex items-center gap-2">
              <img src="/favicon.svg" alt="" aria-hidden="true" className="h-10 w-10 rounded-xl" />

              <span className="text-xl font-bold tracking-tight">
                Codlumi{" "}
                <span className="text-violet-300">
                  AI
                </span>
              </span>
            </div>

            <button
              type="button"
              className="md:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation"
            >
              <X size={20} />
            </button>
          </div>

          {/* NAVIGATION */}
          <nav className="space-y-1 px-3 py-5">
            <p className="px-3 pb-3 text-[10px] font-semibold tracking-widest text-codlumi-muted">WORKSPACE</p>
            {navigation.map(({ label, icon: Icon }) => (
              <button
                type="button"
                key={label}
                onClick={() => choosePage(label)}
                aria-current={
                  activePage === label
                    ? "page"
                    : undefined
                }
                className={`flex w-full items-center gap-3 rounded-lg
                  px-3 py-2.5 text-left text-sm font-medium transition
                  ${
                    activePage === label
                      ? "bg-violet-950/60 text-violet-300"
                      : "text-codlumi-muted hover:bg-zinc-800"
                  }`}
              >
                <Icon size={19} />
                {label}
              </button>
            ))}
          </nav>

          {/* SIDEBAR INFORMATION */}
          <div className="mx-3 mt-8 rounded-xl border border-violet-800/40 bg-violet-950/30 p-4">
            <Sparkles
              className="text-violet-300"
              size={22}
            />

            <p className="mt-3 text-sm font-semibold">
              Practice like a developer
            </p>

            <p className="mt-1 text-xs leading-5 text-codlumi-muted">
              Solve real engineering tasks,
              not just isolated questions.
            </p>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main className="min-w-0 flex-1">
          {/* HEADER */}
          <header className="sticky top-0 z-10 flex items-center justify-between border-b border-codlumi-border bg-codlumi-bg/95 px-5 py-3 md:px-7">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="md:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation"
              >
                <Menu size={23} />
              </button>

              <h1 className="font-semibold">
                {activePage === "Assessments" &&
                selectedAssessment
                  ? "Assessment Workspace"
                  : activePage}
              </h1>
            </div>

            <ProfileHeader
              key={activePage}
              onNavigate={choosePage}
            />
          </header>

          {/* PAGE CONTENT */}
          <div className={`mx-auto p-4 md:p-7 ${activePage === "Assessments" && selectedAssessment ? "max-w-[1800px]" : "max-w-7xl"}`}>
            {activePage === "Assessments" &&
            selectedAssessment ? (
              <AssessmentWorkspace
                key={String(selectedAssessment.id)}
                assessment={selectedAssessment}
                onBack={closeAssessment}
                onResultSaved={refreshProgress}
                onCodeChange={setInterviewAssessment}
                onStartInterview={startProjectInterview}
              />
            ) : activePage === "Dashboard" ||
              activePage === "Assessments" ? (
              <>
                {/* HERO */}
                <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="codlumi-hero rounded-3xl border border-violet-800/50 p-6 text-white md:p-8">
                  <p className="text-sm font-medium text-indigo-300">
                    CODLUMI / ENGINEERING LAB
                  </p>

                  <h2 className="mt-3 max-w-2xl text-2xl font-bold tracking-tight md:text-3xl">
                    Learn to solve problems like a real
                    software engineer.
                  </h2>

                  <p className="mt-4 max-w-xl text-sm leading-6 text-slate-300">
                    Debug existing projects, improve code,
                    get guided assistance and practice
                    technical explanations.
                  </p>

                  <button
                    type="button"
                    onClick={() => choosePage("Assessments")}
                    className="mt-5 flex items-center gap-2 rounded-xl bg-violet-500 px-6 py-3 text-sm font-semibold hover:bg-violet-400"
                  >
                    Explore assessments
                    <ArrowRight size={17} />
                  </button>
                </div>

                <section className="codlumi-panel flex flex-col justify-between rounded-2xl border border-codlumi-border p-5">
                  <div>
                    <p className="text-xs font-semibold tracking-widest text-codlumi-accent">NEXT STEP</p>
                    <h3 className="mt-3 text-lg font-semibold">Think like an engineer.</h3>
                    <p className="mt-2 text-sm leading-6 text-codlumi-muted">Practice explaining your decisions with an AI technical interview.</p>
                  </div>
                  <button type="button" onClick={() => choosePage("Interview Practice")} className="mt-5 flex items-center gap-2 text-sm font-semibold text-violet-300"><Mic size={17} /> Open interview lab <ArrowRight size={15} /></button>
                </section>
                </div>

                {/* DASHBOARD STATISTICS */}
                {activePage === "Dashboard" && (
                  <>
                    <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-codlumi-text">
                          Your Practice Overview
                        </h3>

                        <p className="mt-1 text-xs text-codlumi-muted">
                          Track your engineering practice
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={refreshCloudDashboard}
                        disabled={cloudStatus === "loading"}
                        className="flex items-center gap-2 rounded-lg border border-codlumi-border bg-codlumi-surface px-3 py-2 text-xs font-semibold text-codlumi-muted hover:bg-codlumi-bg disabled:opacity-50"
                      >
                        <RefreshCw
                          size={15}
                          className={
                            cloudStatus === "loading"
                              ? "animate-spin"
                              : ""
                          }
                        />
                        Refresh
                      </button>
                    </div>

                    {cloudError && (
                      <div
                        role="alert"
                        className="mt-4 flex items-start gap-3 rounded-xl border border-red-800/70 bg-red-950/60 p-4 text-sm text-red-300"
                      >
                        <AlertCircle
                          size={18}
                          className="shrink-0"
                        />

                        <span>
                          Could not load cloud statistics:
                          {" "}
                          {cloudError}
                        </span>
                      </div>
                    )}

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {[
                        [
                          "Available Challenges",
                          assessments.length,
                          Code2,
                        ],
                        [
                          "Completed",
                          completedDisplay,
                          CheckCircle2,
                        ],
                        [
                          "Attempts Recorded",
                          attemptsDisplay,
                          Clock3,
                        ],
                      ].map(([label, value, Icon]) => (
                        <div
                          key={label}
                          className="codlumi-panel rounded-xl border border-codlumi-border p-4"
                        >
                          <Icon
                            className="text-violet-300"
                            size={22}
                          />

                          <p className="mt-3 text-3xl font-bold tabular-nums">
                            {value}
                          </p>

                          <p className="mt-1 text-sm text-codlumi-muted">
                            {label}
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* RESUME PREVIOUS ASSESSMENT */}
                {savedAssessment && (
                  <section className="mt-8 rounded-2xl border border-violet-800/70 bg-violet-950/60 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-violet-300">
                          CONTINUE WHERE YOU LEFT OFF
                        </p>

                        <h3 className="mt-2 text-lg font-bold text-codlumi-text">
                          {savedAssessment.title}
                        </h3>

                        <p className="mt-2 text-sm text-codlumi-muted">
                          {hasSubmittedAssessment
                            ? "Your assessment has been submitted. You can review it or continue to the AI interview."
                            : "Your previous assessment is available to resume."}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            openAssessment(savedAssessment)
                          }
                          className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white"
                        >
                          {hasSubmittedAssessment
                            ? "Review Assessment"
                            : "Resume Assessment"}
                        </button>

                        {hasSubmittedAssessment && (
                          <button
                            type="button"
                            onClick={startSavedInterview}
                            className="flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white"
                          >
                            <Mic size={17} />
                            Start AI Interview
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {/* AI ASSESSMENT GENERATOR */}
                <div className="mt-6">
                  <GenerateAssessment onStart={openAssessment} />
                </div>

                {/* ASSESSMENTS HEADING */}
                <div className="mb-4 mt-7">
                  <h3 className="text-xl font-bold">
                    {activePage === "Dashboard"
                      ? "Recommended assessments"
                      : "All assessments"}
                  </h3>

                  <p className="mt-2 text-sm text-codlumi-muted">
                    Start with a realistic development challenge.
                  </p>
                </div>

                {/* PREDEFINED ASSESSMENTS */}
                <div className="grid gap-3 lg:grid-cols-3">
                  {assessments.map((item) => (
                    <article
                      key={item.id}
                      className="codlumi-panel codlumi-challenge rounded-xl border border-codlumi-border p-5"
                    >
                      <span className="rounded-full bg-violet-950/60 px-3 py-1 text-xs font-semibold text-violet-300">
                        {item.difficulty}
                      </span>

                      <p className="mt-5 text-xs font-medium text-codlumi-muted">
                        {item.category}
                      </p>

                      <h4 className="mt-2 text-lg font-bold">
                        {item.title}
                      </h4>

                      <p className="mt-3 min-h-16 text-sm leading-6 text-codlumi-muted">
                        {item.description}
                      </p>

                      <div className="mt-5 flex items-center gap-2 text-xs text-codlumi-muted">
                        <Clock3 size={15} />
                        {item.duration}
                      </div>

                      <button
                        type="button"
                        onClick={() => openAssessment(item)}
                        className="mt-5 flex w-full items-center justify-between gap-2 rounded-lg border border-codlumi-border px-3 py-2.5 text-sm font-semibold text-violet-300 hover:bg-violet-950/60"
                      >
                        View challenge
                        <ArrowRight size={16} />
                      </button>
                    </article>
                  ))}
                </div>
              </>
            ) : activePage === "My Profile" ? (
              <DeveloperProfile />
            ) : activePage === "My Progress" ? (
              <ProgressDashboard />
            ) : activePage === "Interview Practice" ? (
              <InterviewPractice
                key={
                  interviewAssessment?.title || "general"
                }
                assessment={interviewAssessment}
              />
            ) : activePage === "Settings" ? (
              <AccountSettings />
            ) : (
              <section className="rounded-2xl border border-codlumi-border bg-codlumi-surface p-8">
                <h2 className="text-2xl font-bold">
                  {activePage}
                </h2>

                <p className="mt-3 text-codlumi-muted">
                  This section is currently unavailable.
                </p>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
