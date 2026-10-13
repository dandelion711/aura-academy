import { useRef, useState } from "react";
import { Check, Copy, KeyRound, Link2, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import {
  createStudentLoginLink,
  createTeacherLoginLink,
  loginLinkErrorMessage,
  revokeStudentLoginLink,
  type CreatedLoginLink,
} from "@/lib/login-links";
import { gsap, useGSAP } from "@/lib/motion";
import { StudentLoginDetails, type StudentLoginDetailsProps } from "./StudentLoginDetails";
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
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<CreatedLoginLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const revision = useRef(0);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-created-link]", {
          y: 10,
          opacity: 0,
          duration: 0.35,
          stagger: 0.06,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope: content, dependencies: [link?.id, open], revertOnUpdate: true },
  );
  const create = async () => {
    if (pending.current) return;
    pending.current = true;
    const request = revision.current;
    setBusy(true);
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
      setBusy(false);
    }
  };
  const revoke = async () => {
    if (!link || pending.current) return;
    pending.current = true;
    const request = revision.current;
    setBusy(true);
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
      setBusy(false);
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
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        revision.current++;
        setOpen(value);
        setError("");
        setCopied(false);
        if (!value) setLink(null);
      }}
    >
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
            <DialogDescription>
              {tr("Give {value0} a simple way to sign in without entering a password.", {
                value0: student.name,
              })}
            </DialogDescription>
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
              {busy ? <Loader2 className="motion-safe:animate-spin" /> : <Link2 />}
              {tr(busy ? "Working…" : link ? "Create replacement link" : "Create sign-in link")}
            </Button>
            {link && (
              <Button
                variant="outline"
                onClick={() => void revoke()}
                disabled={busy}
                className="min-h-12 rounded-xl"
              >
                {tr("Revoke link")}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
