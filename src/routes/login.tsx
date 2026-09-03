import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { demoCredentials, type UserRole } from "@/lib/portal-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — Aura University" },
      { name: "description", content: "Sign in to your Aura University learning center." },
    ],
  }),
  component: LoginPage,
});

const roleCopy: Record<UserRole, { label: string; eyebrow: string; title: string; body: string }> =
  {
    student: {
      label: "Student",
      eyebrow: "Your learning, in one place",
      title: "Welcome back to Aura.",
      body: "See what is happening today, stay on top of your progress, and keep every part of your course close at hand.",
    },
    teacher: {
      label: "Teacher",
      eyebrow: "Your classroom, thoughtfully organized",
      title: "Welcome back, teacher.",
      body: "Manage your classes, students, attendance, and learning materials from one calm workspace.",
    },
    admin: {
      label: "Administrator",
      eyebrow: "The whole school, clearly in view",
      title: "Welcome back, admin.",
      body: "Support teachers, organize classes, and keep student operations running smoothly.",
    },
  };

function LoginPage() {
  const navigate = useNavigate();
  const { user, signIn, demoMode, loading } = useAuth();
  const [role, setRole] = useState<UserRole>("student");
  const [email, setEmail] = useState(demoMode ? demoCredentials.student.email : "");
  const [password, setPassword] = useState(demoMode ? demoCredentials.student.password : "");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) void navigate({ to: "/portal" });
  }, [loading, navigate, user]);

  const selectRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setError("");
    if (demoMode) {
      setEmail(demoCredentials[nextRole].email);
      setPassword(demoCredentials[nextRole].password);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      await navigate({ to: "/portal" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="portal-surface relative min-h-screen overflow-hidden px-5 py-5 sm:px-8 sm:py-8">
      <div className="portal-orb portal-orb-one" />
      <div className="portal-orb portal-orb-two" />
      <div className="relative mx-auto grid min-h-[calc(100vh-2.5rem)] max-w-[1240px] overflow-hidden rounded-[32px] border border-white/70 bg-white/70 shadow-[0_32px_100px_rgba(30,47,67,0.13)] backdrop-blur-2xl lg:grid-cols-[1.06fr_0.94fr]">
        <section className="relative hidden min-h-[720px] overflow-hidden bg-[#17324b] p-14 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="absolute inset-0 opacity-50 [background:radial-gradient(circle_at_80%_18%,#477ba0_0,transparent_32%),radial-gradient(circle_at_12%_86%,#365f65_0,transparent_35%)]" />
          <div className="absolute -right-28 top-36 h-96 w-96 rounded-full border border-white/10" />
          <div className="absolute -right-5 top-56 h-56 w-56 rounded-full border border-white/10" />

          <Link to="/" className="relative flex items-center gap-3 text-white">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 backdrop-blur">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="font-serif text-xl">Aura University</span>
          </Link>

          <div className="relative max-w-lg pb-10">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-sky-200">
              {roleCopy[role].eyebrow}
            </p>
            <h1 className="font-serif text-6xl font-light leading-[1.03] tracking-[-0.035em]">
              {roleCopy[role].title}
            </h1>
            <p className="mt-7 max-w-md text-base leading-7 text-slate-200/85">
              {roleCopy[role].body}
            </p>
            <div className="mt-10 flex gap-6 text-sm text-slate-200">
              <span className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-300" /> Secure access
              </span>
              <span className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-300" /> Everything in one place
              </span>
            </div>
          </div>

          <p className="relative text-xs text-slate-400">
            © {new Date().getFullYear()} Aura University
          </p>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-12 lg:p-16">
          <div className="w-full max-w-md">
            <Link
              to="/"
              className="mb-12 inline-flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-slate-900 lg:hidden"
            >
              <ArrowLeft className="h-4 w-4" /> Back to Aura University
            </Link>
            <div className="mb-9 lg:hidden">
              <p className="font-serif text-2xl text-slate-900">Aura University</p>
            </div>

            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-700">
              Learning center
            </p>
            <h2 className="mt-3 font-serif text-4xl font-light tracking-tight text-slate-900">
              Sign in
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Choose your account type and enter the details provided by Aura.
            </p>

            <div
              className="mt-8 grid grid-cols-3 rounded-2xl bg-slate-100/90 p-1.5"
              aria-label="Account type"
            >
              {(Object.keys(roleCopy) as UserRole[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectRole(key)}
                  className={`rounded-xl px-2 py-2.5 text-xs font-medium transition-all sm:text-sm ${
                    role === key
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {key === "admin" ? "Admin" : roleCopy[key].label}
                </button>
              ))}
            </div>

            <form className="mt-8 space-y-5" onSubmit={submit}>
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm text-slate-700">
                  Email address
                </Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@aura.university"
                  required
                  className="h-12 rounded-xl border-slate-200 bg-white/80 px-4 shadow-none focus-visible:ring-sky-500"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-sm text-slate-700">
                    Password
                  </Label>
                  <button
                    type="button"
                    className="text-xs font-medium text-sky-700 hover:text-sky-900"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    className="h-12 rounded-xl border-slate-200 bg-white/80 px-4 pr-12 shadow-none focus-visible:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <Button
                disabled={submitting}
                type="submit"
                className="h-12 w-full rounded-xl bg-[#17324b] text-white hover:bg-[#244a69]"
              >
                {submitting ? "Signing in…" : `Continue as ${roleCopy[role].label}`}
                {!submitting && <ArrowRight className="ml-2 h-4 w-4" />}
              </Button>
            </form>

            {demoMode && (
              <div className="mt-7 flex items-start gap-3 rounded-2xl border border-sky-100 bg-sky-50/70 p-4 text-xs leading-5 text-sky-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  <strong>Preview mode.</strong> The demo login is filled in for you. Switch account
                  types above to explore every portal.
                </p>
              </div>
            )}

            <p className="mt-8 text-center text-xs text-slate-400">
              Need help?{" "}
              <a
                href="mailto:hello@globalonline.university"
                className="text-slate-600 hover:text-sky-700"
              >
                Contact student support
              </a>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
