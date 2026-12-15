import { useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, Link2, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GlassButton, GlassInput, GlassModal } from "@/components/ui/portal-glass";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import {
  createStudentLoginLink,
  createTeacherLoginLink,
  loginLinkErrorMessage,
  revokeStudentLoginLink,
  type CreatedLoginLink,
} from "@/lib/login-links";
import { animateEntrance } from "@/lib/motion";
import { StudentLoginDetails, type StudentLoginDetailsProps } from "./StudentLoginDetails";
import { useStudentGlass } from "./StudentPortalShared";
import { portalLoginAction } from "./action-styles";

type Props = StudentLoginDetailsProps & {
  student: { id: string; name: string; status: string };
};

export function StudentLoginLinkDialog(props: Props) {
  return props.credentials ? (
    <StudentLoginDetails {...props} compact />
  ) : (
    <SignInLinkDialog {...props} />
  );
}

export function TeacherLoginLinkDialog({ teacher }: { teacher: Props["student"] }) {
  return <SignInLinkDialog student={teacher} accountRole="teacher" />;
}

function SignInLinkDialog({
  student,
  accountRole = "student",
}: Props & { accountRole?: "student" | "teacher" }) {
  const { tr, intlLocale } = usePortalI18n();
  const { demoMode } = useAuth();
  const glass = useStudentGlass();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<CreatedLoginLink | null>(null);
  const [busyAction, setBusyAction] = useState<"create" | "revoke" | null>(null);
  const busy = busyAction !== null;
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const revision = useRef(0);
  useEffect(() => {
    if (!open) return;
    const container = content.current;
    if (!container) return;
    return animateEntrance(container.querySelectorAll<HTMLElement>("[data-created-link]"), {
      y: 10,
      duration: 260,
      staggerMs: 50,
    });
  }, [link?.id, open]);
  const create = async () => {
    if (pending.current) return;
    pending.current = true;
    const request = revision.current;
    setBusyAction("create");
    setError("");
    setCopied(false);
    try {
      const next = await (
        accountRole === "teacher" ? createTeacherLoginLink : createStudentLoginLink
      )(student.id);
      if (request === revision.current) setLink(next);
    } catch (caught) {
      if (request === revision.current) setError(loginLinkErrorMessage(caught));
    } finally {
      pending.current = false;
      setBusyAction(null);
    }
  };
  const revoke = async () => {
    if (!link || pending.current) return;
    pending.current = true;
    const request = revision.current;
    setBusyAction("revoke");
    setError("");
    try {
      await revokeStudentLoginLink(link.id);
      if (request === revision.current) {
        setLink(null);
        setCopied(false);
      }
    } catch (caught) {
      if (request === revision.current) setError(loginLinkErrorMessage(caught));
    } finally {
      pending.current = false;
      setBusyAction(null);
    }
  };
  const copy = async () => {
    if (!link) return;
    const request = revision.current;
    setCopied(false);
    setError("");
    try {
      await navigator.clipboard.writeText(link.url);
      if (request === revision.current) setCopied(true);
    } catch {
      if (request === revision.current) setError("Select and copy the sign-in link below.");
    }
  };
  const handleOpenChange = (value: boolean) => {
    revision.current++;
    setOpen(value);
    setError("");
    setCopied(false);
    if (!value) setLink(null);
  };

  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          size="md"
          className="min-h-11 max-w-full"
          disabled={student.status !== "active"}
          aria-label={tr("Create sign-in link for {value0}", { value0: student.name })}
          title={tr("Create sign-in link")}
          icon={<Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
          onClick={() => handleOpenChange(true)}
        >
          {tr("Create sign-in link")}
        </GlassButton>
        {open && (
          <GlassModal
            open
            onOpenChange={handleOpenChange}
            role="dialog"
            size="lg"
            className="aura-glass-overlay-modal"
          >
            <GlassModal.Header>
              <GlassModal.Title>
                {tr(accountRole === "teacher" ? "Teacher sign-in link" : "Student sign-in link")}
              </GlassModal.Title>
              <GlassModal.Close aria-label={tr("Close")} data-side="far" />
            </GlassModal.Header>
            <GlassModal.Body className="aura-overlay-body">
              <div ref={content} className="space-y-4">
                <div className="flex items-center gap-3 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--lg-surface)] text-[var(--lg-fill)]">
                    <KeyRound className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--lg-foreground)]">
                      {student.name}
                    </p>
                    <p className="mt-1 text-sm text-[var(--lg-muted)]">
                      {tr("One use · Valid for 7 days")}
                    </p>
                  </div>
                </div>
                <p className="aura-overlay-description">
                  {tr(
                    accountRole === "teacher"
                      ? "Creating a new link replaces this teacher's previous unused link. Their existing sign-ins stay active."
                      : "Creating a new link replaces this student's previous unused link. Their existing sign-ins stay active.",
                  )}
                </p>
                {demoMode && (
                  <p className="aura-overlay-muted text-sm leading-6">
                    {tr("Sign-in links are unavailable in preview mode.")}
                  </p>
                )}
                {link && (
                  <div className="space-y-3">
                    <div data-created-link>
                      <label
                        htmlFor={`student-link-${student.id}`}
                        className="aura-overlay-label mb-2"
                      >
                        {tr("Sign-in link")}
                      </label>
                      <GlassInput
                        id={`student-link-${student.id}`}
                        readOnly
                        size="lg"
                        value={link.url}
                        onFocus={(event) => event.target.select()}
                        className="aura-overlay-input"
                      />
                    </div>
                    <p data-created-link className="aura-overlay-muted text-sm">
                      {tr("Available until {value0}", {
                        value0: new Date(link.expires_at).toLocaleString(intlLocale, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        }),
                      })}
                    </p>
                    <p
                      data-created-link
                      className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/12 p-3 text-sm leading-6 text-[var(--lg-foreground)]"
                    >
                      <ShieldCheck
                        className="mt-1 h-4 w-4 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                      {tr(
                        accountRole === "teacher"
                          ? "Anyone with this unused link can sign in as this teacher. Share it privately with them."
                          : "Anyone with this unused link can sign in as this student. Share it privately with them.",
                      )}
                    </p>
                    <GlassButton
                      data-created-link
                      type="button"
                      variant="filled"
                      size="lg"
                      onClick={() => void copy()}
                      className="min-h-12 w-full justify-center"
                      disabled={busy}
                      icon={
                        copied ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )
                      }
                    >
                      {tr(copied ? "Link copied" : "Copy sign-in link")}
                    </GlassButton>
                    {copied && (
                      <p role="status" className="aura-overlay-success text-sm">
                        {tr(
                          accountRole === "teacher"
                            ? "Link copied. Send it privately to the teacher."
                            : "Link copied. Send it privately to the student.",
                        )}
                      </p>
                    )}
                  </div>
                )}
                {error && (
                  <p role="alert" className="aura-overlay-error">
                    {tr(error)}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 pt-1">
                  <GlassButton
                    type="button"
                    onClick={() => void create()}
                    disabled={busy || demoMode}
                    variant={link ? "glass" : "filled"}
                    size="lg"
                    loading={busyAction === "create"}
                    icon={
                      busyAction === "create" ? undefined : (
                        <Link2 className="h-4 w-4" aria-hidden="true" />
                      )
                    }
                    className="min-h-12 flex-1 justify-center"
                  >
                    {tr(
                      busyAction === "create"
                        ? "Creating link…"
                        : link
                          ? "Create replacement link"
                          : "Create sign-in link",
                    )}
                  </GlassButton>
                  {link && (
                    <GlassButton
                      type="button"
                      destructive
                      size="lg"
                      onClick={() => void revoke()}
                      disabled={busy}
                      loading={busyAction === "revoke"}
                      className="min-h-12"
                    >
                      {tr(busyAction === "revoke" ? "Revoking…" : "Revoke link")}
                    </GlassButton>
                  )}
                </div>
              </div>
            </GlassModal.Body>
          </GlassModal>
        )}
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={portalLoginAction}
          disabled={student.status !== "active"}
          aria-label={tr("Create sign-in link for {value0}", { value0: student.name })}
          title={tr("Create sign-in link")}
        >
          <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {tr("Create sign-in link")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="max-h-[85dvh] overflow-y-auto">
        <div ref={content}>
          <DialogHeader>
            <DialogTitle>
              {tr(accountRole === "teacher" ? "Teacher sign-in link" : "Student sign-in link")}
            </DialogTitle>
          </DialogHeader>
          <div className="mt-6 flex items-center gap-3 rounded-2xl bg-sky-50 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#173c5a]">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">{student.name}</p>
              <p className="mt-1 text-sm text-slate-600">{tr("One use · Valid for 7 days")}</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {tr(
              accountRole === "teacher"
                ? "Creating a new link replaces this teacher's previous unused link. Their existing sign-ins stay active."
                : "Creating a new link replaces this student's previous unused link. Their existing sign-ins stay active.",
            )}
          </p>
          {demoMode && (
            <p className="mt-4 text-sm leading-6 text-slate-600">
              {tr("Sign-in links are unavailable in preview mode.")}
            </p>
          )}
          {link && (
            <div className="mt-5 space-y-3">
              <div data-created-link>
                <label
                  htmlFor={`student-link-${student.id}`}
                  className="mb-2 block text-sm font-medium text-slate-800"
                >
                  {tr("Sign-in link")}
                </label>
                <Input
                  id={`student-link-${student.id}`}
                  readOnly
                  value={link.url}
                  onFocus={(event) => event.target.select()}
                  className="h-12 text-sm"
                />
              </div>
              <p data-created-link className="text-sm text-slate-600">
                {tr("Available until {value0}", {
                  value0: new Date(link.expires_at).toLocaleString(intlLocale, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                })}
              </p>
              <p
                data-created-link
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950"
              >
                <ShieldCheck className="mt-1 h-4 w-4 shrink-0" />
                {tr(
                  accountRole === "teacher"
                    ? "Anyone with this unused link can sign in as this teacher. Share it privately with them."
                    : "Anyone with this unused link can sign in as this student. Share it privately with them.",
                )}
              </p>
              <Button
                data-created-link
                onClick={() => void copy()}
                className="min-h-12 w-full rounded-xl"
                disabled={busy}
              >
                {copied ? <Check /> : <Copy />}
                {tr(copied ? "Link copied" : "Copy sign-in link")}
              </Button>
              {copied && (
                <p role="status" className="text-sm text-emerald-800">
                  {tr(
                    accountRole === "teacher"
                      ? "Link copied. Send it privately to the teacher."
                      : "Link copied. Send it privately to the student.",
                  )}
                </p>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm leading-6 text-red-800">
              {tr(error)}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              onClick={() => void create()}
              disabled={busy || demoMode}
              variant={link ? "outline" : "default"}
              className="min-h-12 flex-1 rounded-xl"
            >
              {busyAction === "create" ? (
                <Loader2 className="motion-safe:animate-spin" />
              ) : (
                <Link2 />
              )}
              {tr(
                busyAction === "create"
                  ? "Creating link…"
                  : link
                    ? "Create replacement link"
                    : "Create sign-in link",
              )}
            </Button>
            {link && (
              <Button
                variant="outline"
                onClick={() => void revoke()}
                disabled={busy}
                className="min-h-12 rounded-xl"
              >
                {tr(busyAction === "revoke" ? "Revoking…" : "Revoke link")}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
