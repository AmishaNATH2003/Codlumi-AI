
import { Component, lazy, Suspense, useEffect, useState } from "react";

import ProfileHeader from "./components/ProfileHeader";

import { challenges } from "./data/challenges";
import { supabase } from "./lib/supabase";
import { calculateVerifiedStats } from "./lib/verifiedStats.mjs";
import { getAssessmentResults } from "./utils/progressStorage";

import {
  saveAssessmentSession,
  getAssessmentSession,
} from "./utils/assessmentSession";

import Onboarding from "./components/Onboarding";
import PracticeStreak from "./components/PracticeStreak";
import PersonalReviewOverview from "./components/PersonalReviewOverview";
import { readUserStorage, writeUserStorage } from "./utils/userStorage";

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

const AssessmentWorkspace = lazy(() => import("./components/AssessmentWorkspace"));
const ProgressDashboard = lazy(() => import("./components/ProgressDashboard"));
const InterviewPractice = lazy(() => import("./components/InterviewPractice"));
const GenerateAssessment = lazy(() => import("./components/GenerateAssessment"));
const DeveloperProfile = lazy(() => import("./components/DeveloperProfile"));
const AccountSettings = lazy(() => import("./components/AccountSettings"));

class PageErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <section role="alert" className="rounded-2xl border border-slate-300 bg-white p-6 text-slate-900">
        <h2 className="text-lg font-semibold">Unable to load this section</h2>
        <p className="mt-2 text-sm text-slate-600">
          A temporary error may have interrupted loading. You can navigate to another page or reload the app.
          Reloading may discard unsaved changes.
        </p>
        <button type="button" className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white" onClick={() => window.location.reload()}>
          Reload app
        </button>
      </section>
    );
  }
}

function PageLoading() {
  return (
    <div role="status" className="flex min-h-64 items-center justify-center gap-3">
      <RefreshCw size={20} className="animate-spin" aria-hidden="true" />
      <span>Loading workspace...</span>
    </div>
  );
}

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
  const [showGenerator, setShowGenerator] = useState(false);
  const [assessmentFilter, setAssessmentFilter] = useState("All");
  const [assessmentSearch, setAssessmentSearch] = useState("");
  const filteredAssessments = assessments.filter(item => (assessmentFilter === "All" || item.id === {Java:1,SQL:2,React:3}[assessmentFilter]) && [item.title,item.description,item.category,item.difficulty,({1:"Java",2:"SQL",3:"React"})[item.id]].join(" ").toLowerCase().includes(assessmentSearch.trim().toLowerCase()));
  const [preferences, setPreferences] = useState(() => readUserStorage("onboarding:v1", null));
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
        const rows = [];
        for (let offset = 0; !cancelled; offset += 500) {
          const { data, error } = await supabase.from("codlumi_verified_activity")
            .select("proof_id,kind,subject_id,score,completed_at")
            .eq("kind", "assessment")
            .order("completed_at", { ascending: true })
            .order("proof_id", { ascending: true })
            .range(offset, offset + 499);
          if (error) throw error;
          rows.push(...data);
          if (data.length < 500) break;
        }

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
  const { uniqueAssessments: completedCount, attempts: attemptsCount, averageScore } = calculateVerifiedStats(cloudAssessments);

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

  if (!preferences) return <Onboarding onFinish={value => { writeUserStorage("onboarding:v1", value); setPreferences(value); }} />;

  const preferredId = { Java: 1, SQL: 2, React: 3 }[preferences.technology];
  const recommended = [...assessments].sort((a,b) => Number(b.id === preferredId) - Number(a.id === preferredId));
  const localDate = new Date();
  const dayIndex = Math.floor(Date.UTC(localDate.getFullYear(), localDate.getMonth(), localDate.getDate()) / 86400000);
  const dailyChallenge = assessments[dayIndex % assessments.length];
  return (
    <div className={`min-h-screen cl-ambient-shell cl-premium-shell bg-[#f7f8fc] text-slate-900 ${activePage === "Dashboard" ? "codlumi-dark cl-dashboard" : selectedAssessment ? "codlumi-dark cl-dashboard cl-workspace-shell" : activePage === "Assessments" ? "codlumi-dark cl-dashboard cl-library" : "codlumi-dark cl-dashboard cl-feature-shell"}`}>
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
          className={`fixed inset-y-0 left-0 z-30 w-64
            transform border-r border-slate-200 bg-white
            transition-transform md:static md:translate-x-0
            ${
              sidebarOpen
                ? "translate-x-0"
                : "-translate-x-full"
            }`}
        >
          {/* LOGO */}
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-7">
            <div className="flex items-center gap-2">
              <Code2 size={26} aria-hidden="true" />
              <span className="text-xl font-bold tracking-tight">Codlumi AI</span>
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
          <nav className="space-y-2 px-4 py-6">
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
                className={`flex w-full items-center gap-3 rounded-xl
                  px-4 py-3 text-left text-sm font-medium transition
                  ${
                    activePage === label
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
              >
                <Icon size={19} />
                {label}
              </button>
            ))}
          </nav>

          {/* SIDEBAR INFORMATION */}
          <div className="cl-sidebar-note mx-4 mt-8 rounded-2xl bg-indigo-50 p-4">
            <Sparkles
              className="text-indigo-600"
              size={22}
            />

            <p className="mt-3 text-sm font-semibold">
              Practice like a developer
            </p>

            <p className="mt-1 text-xs leading-5 text-slate-600">
              Solve real engineering tasks,
              not just isolated questions.
            </p>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <main className="min-w-0 flex-1">
          {/* HEADER */}
          <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-5 md:px-10">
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
          <div className="cl-page-content mx-auto max-w-6xl p-5 md:p-10">
            <PageErrorBoundary key={JSON.stringify([activePage, selectedAssessment?.id, interviewAssessment?.title])}>
            <Suspense fallback={<PageLoading />}>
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
                {activePage === "Dashboard" && (
                  <section className="cl-dashboard-welcome cl-bento-welcome">
                    <div className="cl-bento-art" aria-hidden="true"><i/><i/><i/><i/></div>
                    <div>
                      <p className="cl-muted text-xs">YOUR ENGINEERING WORKSPACE</p>
                      <h2>Welcome to your workspace.</h2>
                      <p className="cl-muted text-sm">{preferences.goal ? `Your focus: ${preferences.goal.toLowerCase()}.` : "Build practical skills, one challenge at a time."}</p>
                    </div>
                    <button type="button" className="cl-button" onClick={() => choosePage("Assessments")}>Explore assessments <ArrowRight size={16}/></button>
                  </section>
                )}
                {activePage === "Assessments" && <section className="cl-dashboard-welcome"><div><p className="cl-muted text-xs">ENGINEERING PRACTICE</p><h2>Build skills by solving real problems.</h2><p className="cl-muted text-sm">Choose a debugging challenge and practice your preferred technology.</p></div></section>}
                {/* DASHBOARD STATISTICS */}
                {activePage === "Dashboard" && (
                  <>
                    <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-slate-900">
                          Your Practice Overview
                        </h3>

                        <p className="mt-1 text-xs text-slate-500">
                          Server-recorded AI static reviews · not runtime-tested
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={refreshCloudDashboard}
                        disabled={cloudStatus === "loading"}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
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
                        className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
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

                    <div className="cl-metric-grid mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        [
                          "Available Challenges",
                          assessments.length,
                          Code2,
                        ],
                        [
                          "Verified completions",
                          completedDisplay,
                          CheckCircle2,
                        ],
                        [
                          "Verified attempts",
                          attemptsDisplay,
                          Clock3,
                        ],
                        ["Average review score", cloudStatus === "ready" && averageScore !== null ? `${averageScore}%` : "—", BarChart3],
                      ].map(([label, value, Icon]) => (
                        <div
                          key={label}
                          className="cl-metric rounded-2xl border border-slate-200 bg-white p-6"
                        >
                          <Icon
                            className="text-indigo-600"
                            size={22}
                          />

                          <p className="mt-4 text-2xl font-bold">
                            {value}
                          </p>

                          <p className="mt-1 text-sm text-slate-500">
                            {label}
                          </p>
                        </div>
                      ))}
                    </div>
                    <PersonalReviewOverview key={cloudRefreshCount} onOpenProgress={() => choosePage("My Progress")} />
                  </>
                )}

                <div className="mt-6">
                  {activePage === "Dashboard" && <section className="cl-bento-actions" aria-label="Practice with AI"><article><Sparkles size={23}/><h3>AI assessment generator</h3><p className="cl-muted text-sm">Generate a debugging project tailored to your practice.</p><button type="button" className="cl-button-secondary" aria-expanded={showGenerator} onClick={() => setShowGenerator(v=>!v)}>{showGenerator ? "Close generator" : "Generate assessment"}</button></article><article><Mic size={23}/><h3>AI interview practice</h3><p className="cl-muted text-sm">Practice explaining your engineering decisions.</p><button type="button" className="cl-button-secondary" onClick={() => choosePage("Interview Practice")}>Practice interview</button></article></section>}
                  {activePage === "Dashboard" && showGenerator && <div className="cl-library mt-4"><PageErrorBoundary><Suspense fallback={<PageLoading />}><GenerateAssessment onStart={item=>{setShowGenerator(false);openAssessment(item);}} /></Suspense></PageErrorBoundary></div>}
                  {activePage === "Assessments" && <PageErrorBoundary><Suspense fallback={<PageLoading />}><GenerateAssessment onStart={openAssessment} /></Suspense></PageErrorBoundary>}
                </div>
                {/* RESUME PREVIOUS ASSESSMENT */}
                {savedAssessment && (
                  <section className="mt-8 rounded-2xl border border-indigo-200 bg-indigo-50 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-indigo-700">
                          CONTINUE WHERE YOU LEFT OFF
                        </p>

                        <h3 className="mt-2 text-lg font-bold text-slate-900">
                          {savedAssessment.title}
                        </h3>

                        <p className="mt-2 text-sm text-slate-600">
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
                          className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white"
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
                <div className="cl-daily-grid mt-8">
                  {activePage === "Dashboard" && <><section className="cl-streak cl-daily-card"><p className="cl-muted text-xs">DAILY CHALLENGE · {dailyChallenge.duration}</p><h2 className="mt-2 text-lg font-semibold">{dailyChallenge.title}</h2><p className="cl-muted mt-2 text-sm">{dailyChallenge.description}</p><button type="button" className="cl-button mt-4" onClick={() => openAssessment(dailyChallenge)}>Start daily challenge <ArrowRight size={16}/></button></section><PracticeStreak key={cloudRefreshCount} /></>}
                </div>

                {/* ASSESSMENTS HEADING */}
                <div className="mb-5 mt-10">
                  <h3 className="text-xl font-bold">
                    {activePage === "Dashboard"
                      ? "Recommended assessments"
                      : "All assessments"}
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    {activePage === "Dashboard" && preferredId ? `Prioritized for your ${preferences.technology} practice goal.` : "Start with a realistic development challenge."}
                  </p>
                </div>

                {activePage === "Assessments" && <div className="cl-library-search"><label htmlFor="challenge-search">Search challenges</label><input id="challenge-search" type="search" value={assessmentSearch} onChange={event=>setAssessmentSearch(event.target.value)} placeholder="Search by title, technology or difficulty"/><span role="status">{filteredAssessments.length} challenges found</span></div>}
                {activePage === "Assessments" && <div className="cl-library-filters" role="group" aria-label="Filter assessments">{["All","Java","SQL","React"].map(tech=><button type="button" key={tech} aria-pressed={assessmentFilter===tech} onClick={()=>setAssessmentFilter(tech)}>{tech}</button>)}</div>}
                {/* PREDEFINED ASSESSMENTS */}
                {activePage === "Assessments" && filteredAssessments.length === 0 && <p className="cl-library-empty">No matching challenges. Try another search or technology.</p>}
                <div className={activePage === "Assessments" ? "cl-library-list" : "grid gap-5 lg:grid-cols-3"}>
                  {(activePage === "Dashboard" ? recommended : filteredAssessments).map((item) => (
                    activePage === "Assessments" ? <article key={item.id} className="cl-library-row"><button type="button" onClick={()=>openAssessment(item)} aria-label={"View challenge: "+item.title}><Code2 size={22}/><div className="cl-challenge-info"><h4>{item.title}</h4><p>{item.description}</p><div className="cl-challenge-tags"><span>{({1:"Java",2:"SQL",3:"React"})[item.id]}</span><span>{item.difficulty}</span><span>{item.duration}</span></div></div><ArrowRight size={18}/></button></article> : <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                    >
                      <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                        {item.difficulty}
                      </span>

                      <p className="mt-5 text-xs font-medium text-slate-500">
                        {item.category}
                      </p>

                      <h4 className="mt-2 text-lg font-bold">
                        {item.title}
                      </h4>

                      <p className="mt-3 min-h-16 text-sm leading-6 text-slate-600">
                        {item.description}
                      </p>

                      <div className="mt-5 flex items-center gap-2 text-xs text-slate-500">
                        <Clock3 size={15} />
                        {item.duration}
                      </div>

                      <button
                        type="button"
                        onClick={() => openAssessment(item)}
                        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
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
              <section className="rounded-2xl border border-slate-200 bg-white p-8">
                <h2 className="text-2xl font-bold">
                  {activePage}
                </h2>

                <p className="mt-3 text-slate-600">
                  This section is currently unavailable.
                </p>
              </section>
            )}
            </Suspense>
            </PageErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
