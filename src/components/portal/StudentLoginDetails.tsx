import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { createStudentLoginLink, type CreatedLoginLink } from "@/lib/login-links";
import type { StudentCredentials } from "@/lib/student-credentials";
import { studentLoginMessage, canonicalStudentSignInUrl } from "@/lib/student-login-message";
import { copyText } from "@/lib/clipboard";
import { portalLoginAction } from "./action-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassButton, GlassInput, GlassSpinner } from "@/components/ui/portal-glass";
import { useStudentGlass } from "./StudentPortalShared";

export type StudentLoginDetailsProps = {
  student: { id: string; name: string; email?: string; status?: string };
  credentials?: StudentCredentials;
  sharedLink?: CreatedLoginLink | null;
  onLinkChange?: (studentId: string, link: CreatedLoginLink) => void;
  compact?: boolean;
};

/** Link tokens and passwords stay in the setup session, never in the cohort draft. */
export function StudentLoginDetails({
  student,
  credentials,
  sharedLink,
  onLinkChange,
  compact = false,
}: StudentLoginDetailsProps) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const { demoMode } = useAuth();
  const id = useId();
  const [localLink, setLocalLink] = useState<CreatedLoginLink | null>(null);
  const link = sharedLink === undefined ? localLink : sharedLink;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const pending = useRef(false);
  const attempted = useRef(false);
  const validLink = !!link && new Date(link.expires_at).getTime() > Date.now();
  const email = credentials?.email ?? student.email;
  const create = useCallback(async () => {
    if (pending.current || demoMode || student.status === "paused") return;
    pending.current = true;
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const next = await createStudentLoginLink(student.id);
      setLocalLink(next);
      onLinkChange?.(student.id, next);
    } catch {
      setError(
        "Could not prepare the sign-in link. Try again. The student account is already saved.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [demoMode, student.id, student.status, onLinkChange]);
  useEffect(() => {
    if (attempted.current || validLink || demoMode || !credentials) return;
    attempted.current = true;
    void create();
  }, [create, validLink, demoMode, credentials]);
  const details = link
    ? credentials
      ? studentLoginMessage(credentials, link.url)
      : canonicalStudentSignInUrl(link.url)
    : "";
  const copy = async () => {
    if (!link || busy) return;
    if (new Date(link.expires_at).getTime() <= Date.now()) {
      await create();
      return;
    }
    setCopied(false);
    setError("");
    try {
      await copyText(details);
      setCopied(true);
    } catch {
      setError("Could not copy. Allow clipboard access and try again.");
    }
  };
  return (
    <section
      aria-label={student.name}
      className={
        compact
          ? "mt-3 min-w-0 space-y-2"
          : glass
            ? "min-w-0 space-y-3 rounded-[22px] border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
            : "min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4"
      }
    >
      {!compact && (
        <>
          <h3
            className={`font-semibold ${glass ? "text-[var(--lg-foreground)]" : "text-slate-900"}`}
          >
            {student.name}
          </h3>
          {email && (
            <div>
              <label
                htmlFor={`${id}-email`}
                className={`mb-1 block text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-800"}`}
              >
                {tr("Email")}
              </label>
              {glass ? (
                <GlassInput
                  id={`${id}-email`}
                  size="lg"
                  value={email}
                  readOnly
                  onFocus={(event) => event.target.select()}
                />
              ) : (
                <Input
                  id={`${id}-email`}
                  value={email}
                  readOnly
                  onFocus={(event) => event.target.select()}
                />
              )}
            </div>
          )}
          {credentials ? (
            <div>
              <label
                htmlFor={`${id}-password`}
                className={`mb-1 block text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-800"}`}
              >
                {tr("Password")}
              </label>
              {glass ? (
                <GlassInput
                  id={`${id}-password`}
                  size="lg"
                  value={credentials.password}
                  readOnly
                  className="font-mono"
                  onFocus={(event) => event.target.select()}
                />
              ) : (
                <Input
                  id={`${id}-password`}
                  value={credentials.password}
                  readOnly
                  className="font-mono"
                  onFocus={(event) => event.target.select()}
                />
              )}
            </div>
          ) : (
            <p
              className={`text-sm leading-6 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
            >
              {tr(
                "Existing passwords can’t be shown. Creating a one-time sign-in link replaces any previous unused link without signing the student out.",
              )}
            </p>
          )}
          {link && (
            <div>
              <label
                htmlFor={`${id}-link`}
                className={`mb-1 block text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-800"}`}
              >
                {tr("Sign-in link")}
              </label>
              {glass ? (
                <GlassInput
                  id={`${id}-link`}
                  size="lg"
                  value={canonicalStudentSignInUrl(link.url)}
                  readOnly
                  onFocus={(event) => event.target.select()}
                />
              ) : (
                <Input
                  id={`${id}-link`}
                  value={canonicalStudentSignInUrl(link.url)}
                  readOnly
                  onFocus={(event) => event.target.select()}
                />
              )}
              <p
                className={`mt-2 text-xs leading-5 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
              >
                {tr("Available until {value0}", {
                  value0: new Date(link.expires_at).toLocaleString(intlLocale),
                })}
              </p>
            </div>
          )}
        </>
      )}
      {demoMode && (
        <p className={`text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}>
          {tr("Sign-in links are unavailable in preview mode.")}
        </p>
      )}
      {busy && (
        <p
          role="status"
          className={
            compact
              ? "sr-only"
              : `flex items-center gap-2 text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`
          }
        >
          {glass ? (
            <GlassSpinner size="sm" aria-hidden="true" />
          ) : (
            <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true" />
          )}
          {tr("Preparing sign-in link…")}
        </p>
      )}
      {error && (
        <p role="alert" className={glass ? "aura-overlay-error" : "text-sm leading-6 text-red-800"}>
          {tr(error)}
        </p>
      )}
      {!validLink &&
        !busy &&
        !demoMode &&
        (glass ? (
          <GlassButton
            type="button"
            variant="glass"
            size="md"
            onClick={() => void create()}
            className="min-h-11 w-full justify-center"
          >
            {tr("Create sign-in link")}
          </GlassButton>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => void create()}
            className="min-h-11 w-full rounded-xl"
          >
            {tr("Create sign-in link")}
          </Button>
        ))}
      {glass ? (
        <GlassButton
          type="button"
          variant={compact ? "glass" : "filled"}
          size="md"
          onClick={() => void copy()}
          disabled={busy || !validLink}
          className="min-h-11 w-full justify-center"
          icon={
            copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )
          }
          aria-label={
            compact ? tr("Copy login details for {value0}", { value0: student.name }) : undefined
          }
        >
          {tr(
            copied
              ? credentials
                ? "Login details copied"
                : "Sign-in link copied"
              : credentials
                ? "Copy login details"
                : "Copy sign-in link",
          )}
        </GlassButton>
      ) : (
        <Button
          type="button"
          onClick={() => void copy()}
          disabled={busy || !validLink}
          className={compact ? portalLoginAction : "min-h-11 w-full rounded-xl"}
          aria-label={
            compact ? tr("Copy login details for {value0}", { value0: student.name }) : undefined
          }
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {tr(
            copied
              ? credentials
                ? "Login details copied"
                : "Sign-in link copied"
              : credentials
                ? "Copy login details"
                : "Copy sign-in link",
          )}
        </Button>
      )}
      {copied && (
        <p role="status" className="sr-only">
          {tr(
            credentials
              ? "Login details copied. Send them privately to the student."
              : "Sign-in link copied. Send it privately to the student.",
          )}
        </p>
      )}
    </section>
  );
}
