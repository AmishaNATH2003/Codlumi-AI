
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
  const [mode, setMode] = useState("login");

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
      <div className="codlumi-dark flex min-h-screen items-center justify-center bg-codlumi-bg">
        <div className="flex items-center gap-3 text-violet-300">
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
    <div className="codlumi-dark codlumi-auth grid min-h-screen items-center gap-10 px-5 py-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:px-16">
      <section className="mx-auto w-full max-w-2xl space-y-6 text-left">
        <p className="text-xs font-semibold tracking-widest text-codlumi-accent">THE ENGINEERING PRACTICE LAB</p>
        <h2 className="text-4xl font-bold tracking-tight sm:text-6xl">Practice the work <span className="text-violet-300">real engineers do.</span></h2>
        <p className="max-w-lg text-base leading-7 text-codlumi-muted">Debug multi-file projects, learn with an AI coach and explain your decisions in technical interviews.</p>
        <div className="codlumi-terminal overflow-hidden rounded-2xl border border-violet-800/50" aria-label="Illustrative coding workspace preview">
          <div className="flex items-center gap-2 border-b border-codlumi-border px-4 py-3 text-xs text-codlumi-muted"><span className="h-2 w-2 rounded-full bg-red-400"/><span className="h-2 w-2 rounded-full bg-amber-400"/><span className="h-2 w-2 rounded-full bg-green-400"/><span className="ml-2">workspace / Calculator.java</span></div>
          <pre className="overflow-x-auto p-5 text-xs leading-7 text-violet-300 sm:text-sm">{"// Find the bug. Explain the fix.\n"}<span className="text-codlumi-accent">{"int total(int price, int quantity) {"}</span>{"\n  return price + quantity;\n}"}</pre>
          <div className="border-t border-codlumi-border px-5 py-3 text-xs text-codlumi-muted"><span className="text-codlumi-accent">AI coach</span> · What should happen when quantity increases?</div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {["Debug projects", "AI feedback", "Interview practice"].map((label) => (
            <div key={label} className="rounded-xl border border-codlumi-border bg-codlumi-surface p-4 text-sm font-medium">{label}</div>
          ))}
        </div>
      </section>
      <div className="mx-auto w-full max-w-md">
        {/* LOGO */}
        <div className="mb-8 flex items-center justify-center gap-3">
          <img src="/favicon.svg" alt="" aria-hidden="true" className="h-10 w-10 rounded-xl" />

          <span className="text-2xl font-extrabold tracking-tight text-codlumi-text">
            Codlumi{" "}
            <span className="text-violet-300">
              AI
            </span>
          </span>
        </div>

        {/* AUTHENTICATION CARD */}
        <div className="codlumi-glass rounded-3xl border border-codlumi-border p-7 sm:p-9">
          <h1 className="text-2xl font-bold text-codlumi-text">
            {heading}
          </h1>

          <p className="mt-2 text-sm leading-6 text-codlumi-muted">
            {description}
          </p>

          {/* ERROR MESSAGE */}
          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-red-950/60 p-4 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          {/* SUCCESS MESSAGE */}
          {message && (
            <div
              role="status"
              className="mt-5 rounded-xl bg-green-950/60 p-4 text-sm leading-6 text-green-300"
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
                  className="mb-2 block text-sm font-semibold text-codlumi-text"
                >
                  Full name
                </label>

                <div className="flex items-center gap-3 rounded-xl border border-codlumi-border px-4">
                  <UserRound
                    size={19}
                    className="text-codlumi-muted"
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
                  className="mb-2 block text-sm font-semibold text-codlumi-text"
                >
                  Email address
                </label>

                <div className="flex items-center gap-3 rounded-xl border border-codlumi-border px-4">
                  <Mail
                    size={19}
                    className="text-codlumi-muted"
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
                  className="mb-2 block text-sm font-semibold text-codlumi-text"
                >
                  {isUpdatePassword
                    ? "New password"
                    : "Password"}
                </label>

                <div className="flex items-center gap-3 rounded-xl border border-codlumi-border px-4">
                  <LockKeyhole
                    size={19}
                    className="text-codlumi-muted"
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
                    className="text-codlumi-muted"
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
                className="text-sm font-semibold text-violet-300 hover:underline"
              >
                Forgot password?
              </button>
            )}

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3.5 font-semibold text-white transition hover:bg-violet-700 disabled:opacity-60"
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
            <div className="mt-7 text-center text-sm text-codlumi-muted">
              {mode === "login" ? (
                <>
                  Don't have an account?{" "}

                  <button
                    type="button"
                    onClick={() =>
                      changeMode("signup")
                    }
                    className="font-semibold text-violet-300 hover:underline"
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
                    className="font-semibold text-violet-300 hover:underline"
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
                  className="inline-flex items-center gap-2 font-semibold text-violet-300"
                >
                  <ArrowLeft size={16} />
                  Back to Login
                </button>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <p className="mt-6 text-center text-xs leading-5 text-codlumi-muted">
          Practice engineering assessments and interviews
          with AI-powered feedback.
        </p>
      </div>
    </div>
  );
}
