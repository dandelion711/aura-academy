import { GlassButton } from "@/components/ui/portal-glass";
import { LoginErrorMessage } from "@/components/auth/LoginErrorMessage";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLocale } from "@/i18n/LocaleProvider";
import { translateLogin } from "@/i18n/login-messages";
import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import type { UserRole } from "@/lib/portal-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoginMascot } from "@/components/auth/LoginMascot";
import { AuraLogo } from "@/components/AuraLogo";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { returnTo?: "/certificates" } => ({
    returnTo: search.returnTo === "/certificates" ? "/certificates" : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Aura Academy" },
      { name: "description", content: "Sign in to your Aura Academy learning center." },
      { name: "theme-color", content: "#eef4f2" },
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
  const { locale } = useLocale();
  const tr = (message: string) => translateLogin(locale, message);

  const navigate = useNavigate();
  const { returnTo } = Route.useSearch();
  const destination = returnTo ?? "/portal";
  const {
    user,
    signIn,
    signInPreview,
    supabaseConfigured,
    loading,
    authError,
    canRetryProfile,
    retryProfile,
  } = useAuth();
  const [role, setRole] = useState<UserRole>("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) void navigate({ to: destination });
  }, [loading, navigate, user, destination]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tr("Unable to sign in."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="portal-surface pwa-login-page relative isolate overflow-clip px-5 py-5 sm:px-8 sm:py-8">
      <div className="portal-orb portal-orb-one" />
      <div className="portal-orb portal-orb-two" />
      <div className="relative mx-auto max-w-[1240px]">
        <div className="pwa-login-card relative grid overflow-hidden rounded-[32px] border border-white/70 bg-white/70 shadow-[0_32px_100px_rgba(30,47,67,0.13)] backdrop-blur-2xl lg:grid-cols-[1.06fr_0.94fr]">
          <section className="relative hidden min-w-0 overflow-hidden bg-[#17324b] gap-8 p-10 text-white xl:p-14 lg:flex lg:flex-col lg:justify-between">
            <div className="absolute inset-0 opacity-50 [background:radial-gradient(circle_at_80%_18%,#477ba0_0,transparent_32%),radial-gradient(circle_at_12%_86%,#365f65_0,transparent_35%)]" />
            <div className="absolute -right-28 top-36 h-96 w-96 rounded-full border border-white/10" />
            <div className="absolute -right-5 top-56 h-56 w-56 rounded-full border border-white/10" />

            <Link to="/" className="relative inline-flex w-fit items-center">
              <AuraLogo alt="Aura" className="h-auto w-36 brightness-0 invert" />
            </Link>

            <div className="relative max-w-lg pb-10">
              <p className="mb-5 text-xs font-semibold uppercase tracking-[0.22em] text-sky-200">
                {tr(roleCopy[role].eyebrow)}
              </p>
              <h1 className="font-serif text-6xl font-light leading-[1.03] tracking-[-0.035em]">
                {tr(roleCopy[role].title)}
              </h1>
              <p className="mt-7 max-w-md text-base leading-7 text-slate-200/85">
                {tr(roleCopy[role].body)}
              </p>
              <div className="mt-10 flex gap-6 text-sm text-slate-200">
                <span className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-300" /> {tr("Secure access")}
                </span>
                <span className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-300" /> {tr("Everything in one place")}
                </span>
              </div>
            </div>

            <p className="relative text-xs text-slate-400">
              © {new Date().getFullYear()} {tr("Aura Academy")}
            </p>
          </section>

          <section className="pwa-login-form-panel relative flex min-w-0 items-center justify-center p-6 sm:p-12 lg:p-12">
            <div className="pwa-login-tools absolute inset-x-6 top-5 z-30 flex items-center justify-between gap-3 sm:inset-x-10 sm:top-7">
              <LanguageSwitcher glass />
            </div>
            <div className="relative z-10 w-full max-w-md pt-28 sm:pt-32 lg:pt-20">
              <Link
                to="/"
                className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-slate-900 lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" /> {tr("Back to Aura Academy")}
              </Link>
              <div className="mb-7 lg:hidden">
                <AuraLogo alt="Aura" className="h-auto w-36" />
              </div>

              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-700">
                {tr("Learning center")}
              </p>
              <h2 className="mt-3 font-serif text-4xl font-light tracking-tight text-slate-900">
                {tr("Sign in")}
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {tr("Enter the account details provided by Aura Academy.")}
              </p>

              <form className="mt-9 space-y-5" onSubmit={submit}>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm text-slate-700">
                    {tr("Email address")}
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="student@aura-academy.uk"
                    required
                    className="h-12 rounded-xl border-slate-200 bg-white/80 px-4 shadow-none focus-visible:ring-sky-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm text-slate-700">
                    {tr("Password")}
                  </Label>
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
                      aria-label={showPassword ? tr("Hide password") : tr("Show password")}
                      className="absolute right-0.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {(authError || error) && (
                  <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    <LoginErrorMessage error={authError || error} />
                  </div>
                )}

                {canRetryProfile && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={loading}
                    onClick={async () => {
                      setError("");
                      await retryProfile();
                    }}
                    className="w-full"
                  >
                    {tr("Retry loading your account")}
                  </Button>
                )}

                <GlassButton
                  variant="filled"
                  disabled={submitting || loading}
                  type="submit"
                  className="aura-glass-sign-in"
                >
                  {submitting ? tr("Signing in…") : tr("Sign in")}
                  {!submitting && <ArrowRight className="ml-2 h-4 w-4" />}
                </GlassButton>
              </form>

              <details className="group mt-5 text-center">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-[11px] text-slate-400 opacity-60 transition hover:text-slate-600 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2">
                  <Sparkles className="h-3 w-3" /> {tr("Preview portal")}
                  <span className="sr-only group-open:hidden"> {tr("options")}</span>
                </summary>
                <div className="mt-3 rounded-xl border border-slate-100 bg-white/60 p-3 text-left">
                  <p className="text-xs leading-5 text-slate-500">
                    {tr("Explore sample data without changing the live academy records.")}
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {(Object.keys(roleCopy) as UserRole[]).map((key) => (
                      <Button
                        key={key}
                        type="button"
                        variant="outline"
                        className="h-9 rounded-xl bg-white/70 px-2 text-xs"
                        onClick={async () => {
                          setRole(key);
                          await signInPreview(key);
                        }}
                      >
                        {key === "admin" ? tr("Admin") : tr(roleCopy[key].label)}
                      </Button>
                    ))}
                  </div>
                </div>
              </details>

              {!supabaseConfigured && (
                <p className="mt-4 text-center text-[11px] text-amber-700">
                  {tr("Live sign-in will be available after a Supabase project is connected.")}
                </p>
              )}

              <p className="mt-8 text-center text-xs text-slate-400">
                {tr("Need help?")}{" "}
                <a
                  href="mailto:support@aura-academy.uk"
                  className="text-slate-600 hover:text-sky-700"
                >
                  {tr("Contact student support")}
                </a>
              </p>
            </div>
          </section>
        </div>
        <LoginMascot />
      </div>
    </main>
  );
}
