
import { useEffect, useState } from "react";

import {

  Mail,
  LockKeyhole,
  UserRound,
  Loader2,
  ArrowLeft,
  Eye,
  EyeOff,
} from "lucide-react";

import { supabase } from "../lib/supabase";
import { setStorageUserId } from "../utils/userStorage";

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [mode, setMode] = useState("landing");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Listen for Supabase authentication changes.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange(
      (event, currentSession) => {
        // Set the current browser-storage owner before
        // rendering authenticated application components.
        setStorageUserId(
          currentSession?.user?.id ?? null
        );

        setSession(currentSession);

        // Handle password recovery links.
        if (event === "PASSWORD_RECOVERY") {
          setMode("update-password");
          setPassword("");
          setError("");
        }

        // Clear authentication form state on logout.
        if (event === "SIGNED_OUT") {
          setMode("login");
          setPassword("");
          setMessage("");
          setError("");
          setShowPassword(false);
        }

        // Initial session has been restored.
        if (event === "INITIAL_SESSION") {
          setInitializing(false);
        }
      }
    );

    return () => {
      data.subscription.unsubscribe();

      // Avoid retaining a previous storage owner
      // when the authentication gate unmounts.
      setStorageUserId(null);
    };
  }, []);

  // Change between login, signup, and recovery screens.
  function changeMode(nextMode) {
    setMode(nextMode);
    setError("");
    setMessage("");
    setPassword("");
    setShowPassword(false);
  }

  // Handle authentication form submission.
  async function handleSubmit(event) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      // SIGN UP
      if (mode === "signup") {
        if (name.trim().length < 2) {
          throw new Error(
            "Please enter your full name."
          );
        }

        if (password.length < 8) {
          throw new Error(
            "Your password must contain at least 8 characters."
          );
        }

        const { data, error: authError } =
          await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: {
                full_name: name.trim(),
              },
              emailRedirectTo: window.location.origin,
            },
          });

        if (authError) {
          throw authError;
        }

        setPassword("");

        if (!data.session) {
          setMessage(
            "Registration received. Please check your email and follow the verification link before logging in."
          );
        } else {
          setMessage(
            "Your account was created successfully."
          );
        }
      }

      // LOGIN
      else if (mode === "login") {
        const { error: authError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });

        if (authError) {
          throw authError;
        }

        setPassword("");
      }

      // FORGOT PASSWORD
      else if (mode === "forgot") {
        const { error: authError } =
          await supabase.auth.resetPasswordForEmail(
            email.trim(),
            {
              redirectTo: window.location.origin,
            }
          );

        if (authError) {
          throw authError;
        }

        setMessage(
          "If an account exists for this email address, you will receive password reset instructions."
        );
      }

      // UPDATE PASSWORD
      else if (mode === "update-password") {
        if (!session) {
          throw new Error(
            "Your password reset session has expired. Request another reset email."
          );
        }

        if (password.length < 8) {
          throw new Error(
            "Please use a password of at least 8 characters."
          );
        }

        const { error: authError } =
          await supabase.auth.updateUser({
            password,
          });

        if (authError) {
          throw authError;
        }

        setPassword("");
        setMode("login");

        setMessage(
          "Password updated successfully. You are signed in."
        );
      }
    } catch (err) {
      setError(
        err.message ||
          "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // INITIAL LOADING SCREEN
  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center codlumi-dark">
        <div className="flex items-center gap-3 text-neutral-200">
          <Loader2
            className="animate-spin"
            size={24}
          />

          <span className="font-medium">
            Loading Codlumi AI...
          </span>
        </div>
      </div>
    );
  }

  // AUTHENTICATED DASHBOARD
  // The profile dropdown handles Logout.
  if (session && mode !== "update-password") {
    return <>{children}</>;
  }

  if (mode === "landing") {
    return (
      <div className="codlumi-dark cl-landing min-h-screen">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6">
          <span className="font-semibold tracking-tight">Codlumi AI</span>
          <button className="cl-button cl-button-secondary" onClick={() => changeMode("login")}>Sign In</button>
        </header>
        <main className="mx-auto max-w-6xl px-6">
          <section className="cl-hero grid min-h-[65vh] items-center gap-10 py-16 md:grid-cols-2">
            <div>
              <p className="cl-muted mb-5 text-xs uppercase tracking-widest">Practical software engineering</p>
              <h1 aria-label="Where developers become engineers." className="max-w-lg text-4xl font-extrabold tracking-tight [font-variant-caps:small-caps] sm:text-5xl">Where Developers Become Engineers.</h1>
              <p className="cl-muted mt-6 max-w-md leading-7">Debug real project code, practice multi-file assessments and explain your engineering decisions in AI interviews.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button className="cl-button" onClick={() => changeMode("signup")}>Get started</button>
                <a className="cl-button cl-button-secondary" href="#experience">Explore the experience</a>
              </div>
            </div>
            <MetalArtwork />
          </section>
          <section id="experience" className="grid gap-4 border-t border-neutral-800 py-12 md:grid-cols-3">
            {[
              ["Engineering assessments", "Investigate Java, SQL and React projects."],
              ["AI debugging coach", "Get contextual hints and static code feedback."],
              ["Interview practice", "Explain your implementation or practice from your resume."]
            ].map(([title, description]) => (
              <article key={title} className="cl-surface cl-feature p-6"><h2 className="font-medium">{title}</h2><p className="cl-muted mt-3 text-sm leading-6">{description}</p></article>
            ))}
          </section>
        </main>
        <footer className="mx-auto max-w-6xl border-t border-neutral-800 px-6 py-6 text-xs cl-muted">Codlumi AI · Built for engineers.</footer>
      </div>
    );
  }

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  const isUpdatePassword =
    mode === "update-password";

  const heading = isSignup
    ? "Create your account"
    : isForgot
      ? "Reset your password"
      : isUpdatePassword
        ? "Choose a new password"
        : "Welcome back";

  const description = isSignup
    ? "Start practicing real software engineering skills."
    : isForgot
      ? "Enter your email to receive a reset link."
      : isUpdatePassword
        ? "Enter a new password for your account."
        : "Sign in to continue your Codlumi AI journey.";

  return (
    <div className="codlumi-dark grid min-h-screen items-center gap-8 px-6 py-10 lg:grid-cols-2 lg:px-16">
      {!isForgot && !isUpdatePassword && <div className="hidden lg:block"><MetalArtwork /><p className="text-center text-lg cl-muted">Where developers become engineers.</p></div>}
      <div className={`mx-auto w-full max-w-sm ${isForgot || isUpdatePassword ? "lg:col-span-2" : ""}`}>
        {!isUpdatePassword && <button type="button" className="mb-6 flex items-center gap-2 text-sm cl-muted" onClick={() => changeMode("landing")}><ArrowLeft size={16}/> Home</button>}
        {/* LOGO */}
        <div className="mb-8 flex items-center justify-center gap-3">
          <img src="/favicon.svg" alt="" aria-hidden="true" className="h-10 w-10 rounded-xl" />

          <span className="text-2xl font-extrabold tracking-tight text-neutral-100">
            Codlumi{" "}
            <span className="text-indigo-600">
              AI
            </span>
          </span>
        </div>

        {/* AUTHENTICATION CARD */}
        <div className="cl-surface p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-neutral-100">
            {heading}
          </h1>

          <p className="mt-2 text-sm leading-6 text-neutral-400">
            {description}
          </p>

          {/* ERROR MESSAGE */}
          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-red-950 p-4 text-sm text-red-200"
            >
              {error}
            </div>
          )}

          {/* SUCCESS MESSAGE */}
          {message && (
            <div
              role="status"
              className="mt-5 rounded-xl bg-green-950 p-4 text-sm leading-6 text-green-200"
            >
              {message}
            </div>
          )}

          {/* AUTHENTICATION FORM */}
          <form
            onSubmit={handleSubmit}
            className="mt-7 space-y-5"
          >
            {/* FULL NAME */}
            {isSignup && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-2 block text-sm font-semibold text-neutral-200"
                >
                  Full name
                </label>

                <div className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-4 focus-within:border-neutral-400">
                  <UserRound
                    size={19}
                    className="text-neutral-500"
                  />

                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(event) =>
                      setName(event.target.value)
                    }
                    placeholder="Enter your full name"
                    className="w-full py-3 outline-none"
                  />
                </div>
              </div>
            )}

            {/* EMAIL ADDRESS */}
            {!isUpdatePassword && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-2 block text-sm font-semibold text-neutral-200"
                >
                  Email address
                </label>

                <div className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-4 focus-within:border-neutral-400">
                  <Mail
                    size={19}
                    className="text-neutral-500"
                  />

                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) =>
                      setEmail(event.target.value)
                    }
                    placeholder="you@example.com"
                    className="w-full py-3 outline-none"
                  />
                </div>
              </div>
            )}

            {/* PASSWORD */}
            {!isForgot && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-2 block text-sm font-semibold text-neutral-200"
                >
                  {isUpdatePassword
                    ? "New password"
                    : "Password"}
                </label>

                <div className="flex items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-4 focus-within:border-neutral-400">
                  <LockKeyhole
                    size={19}
                    className="text-neutral-500"
                  />

                  <input
                    id="auth-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    autoComplete={
                      isSignup || isUpdatePassword
                        ? "new-password"
                        : "current-password"
                    }
                    required
                    minLength={
                      isSignup || isUpdatePassword
                        ? 8
                        : undefined
                    }
                    value={password}
                    onChange={(event) =>
                      setPassword(event.target.value)
                    }
                    placeholder="Enter your password"
                    className="min-w-0 flex-1 py-3 outline-none"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        (previous) => !previous
                      )
                    }
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    className="text-neutral-400"
                  >
                    {showPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* FORGOT PASSWORD */}
            {mode === "login" && (
              <button
                type="button"
                onClick={() =>
                  changeMode("forgot")
                }
                className="text-sm font-semibold text-indigo-600 hover:underline"
              >
                Forgot password?
              </button>
            )}

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              disabled={loading}
              className="cl-button w-full"
            >
              {loading && (
                <Loader2
                  size={18}
                  className="animate-spin"
                />
              )}

              {isSignup
                ? "Create Account"
                : isForgot
                  ? "Send Reset Email"
                  : isUpdatePassword
                    ? "Update Password"
                    : "Sign In"}
            </button>
          </form>

          {/* LOGIN / SIGN UP NAVIGATION */}
          {!isUpdatePassword && (
            <div className="mt-7 text-center text-sm text-neutral-400">
              {mode === "login" ? (
                <>
                  Don't have an account?{" "}

                  <button
                    type="button"
                    onClick={() =>
                      changeMode("signup")
                    }
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Sign Up
                  </button>
                </>
              ) : isSignup ? (
                <>
                  Already have an account?{" "}

                  <button
                    type="button"
                    onClick={() =>
                      changeMode("login")
                    }
                    className="font-semibold text-indigo-600 hover:underline"
                  >
                    Sign In
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    changeMode("login")
                  }
                  className="inline-flex items-center gap-2 font-semibold text-indigo-600"
                >
                  <ArrowLeft size={16} />
                  Back to Login
                </button>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <p className="mt-6 text-center text-xs leading-5 text-neutral-400">
          Practice engineering assessments and interviews
          with AI-powered feedback.
        </p>
      </div>
    </div>
  );
}

function MetalArtwork() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  return (
    <div className="cl-art-stage" onPointerMove={(event) => {
      if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = event.currentTarget.getBoundingClientRect();
      setTilt({ x: (0.5 - (event.clientY - rect.top) / rect.height) * 18, y: ((event.clientX - rect.left) / rect.width - 0.5) * 22 });
    }} onPointerLeave={() => setTilt({ x: 0, y: 0 })}>
      <div className="cl-art-tilt" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
    <svg aria-hidden="true" viewBox="0 0 420 320" className="cl-art-float mx-auto w-full max-w-md">
      <defs>
        <linearGradient id="cl-metal" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#eeeeee"/><stop offset=".24" stopColor="#777"/><stop offset=".48" stopColor="#ddd"/><stop offset=".72" stopColor="#333"/><stop offset="1" stopColor="#aaa"/>
        </linearGradient>
        <radialGradient id="cl-halo"><stop stopColor="#303030"/><stop offset="1" stopColor="#050505"/></radialGradient>
      </defs>
      <ellipse cx="210" cy="160" rx="205" ry="155" fill="url(#cl-halo)"/>
      <g stroke="#999" strokeWidth=".7">
        {[24,16,8,0].map(offset => <g key={offset} transform={`translate(${offset} ${offset})`} fill={offset ? "#333" : "url(#cl-metal)"}>
          <path d="M130 65 L155 90 L85 160 L155 230 L130 255 L35 160 Z"/>
          <path d="M265 65 L240 90 L310 160 L240 230 L265 255 L360 160 Z"/>
          <path d="M218 64 L245 73 L183 255 L156 246 Z"/>
        </g>)}
      </g>
    </svg>
      </div>
    </div>
  );
}
