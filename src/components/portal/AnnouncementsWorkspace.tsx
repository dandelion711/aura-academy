import { usePortalI18n } from "@/i18n/PortalI18n";
import { useState, type FormEvent } from "react";
import { Bell, Megaphone, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import type { ClassRecord } from "@/lib/portal-data";
import type { Announcement, AnnouncementAudience } from "@/lib/portal-workflows";
import { PaginatedDataSection } from "./ExpandableDataSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  GlassButton,
  GlassInput,
  GlassModal,
  GlassSegmentedControl,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { fieldClass, PageHeader } from "./StaffPortalPrimitives";
import { useStudentGlass } from "./StudentPortalShared";

function relativeDate(intlLocale: string, value: string) {
  const date = new Date(value);
  const now = new Date();
  const hours = Math.max(0, Math.round((now.getTime() - date.getTime()) / 3_600_000));
  if (hours < 1) return "Just now";
  if (hours < 24)
    return new Intl.RelativeTimeFormat(intlLocale, { numeric: "auto" }).format(-hours, "hour");
  return date.toLocaleDateString(intlLocale, { month: "short", day: "numeric" });
}

export function AnnouncementsWorkspace({
  role,
  author,
  classes,
  announcements,
  onPublish,
}: {
  role: "teacher" | "admin";
  author: string;
  classes: ClassRecord[];
  announcements: Announcement[];
  onPublish: (announcement: Announcement) => Promise<void>;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const [audience, setAudience] = useState<AnnouncementAudience>("students");
  const [targetClassId, setTargetClassId] = useState(() =>
    role === "teacher" ? (classes[0]?.id ?? "") : "all",
  );
  const [filter, setFilter] = useState<"all" | AnnouncementAudience>("all");
  const [composerOpen, setComposerOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const visible = announcements.filter((item) => filter === "all" || item.audience === filter);
  const effectiveClassId =
    role === "teacher"
      ? classes.some((item) => item.id === targetClassId)
        ? targetClassId
        : (classes[0]?.id ?? "")
      : targetClassId || "all";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (publishing) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const title = String(form.get("title") ?? "").trim();
    const body = String(form.get("body") ?? "").trim();
    const classId = audience === "students" ? effectiveClassId : undefined;
    if (!title || !body) return toast.error(tr("Add a title and message"));
    const classRecord = classes.find((item) => item.id === classId);
    if (role === "teacher" && !classRecord)
      return toast.error(tr("Choose one of your assigned cohorts"));
    setPublishing(true);
    try {
      await onPublish({
        id: crypto.randomUUID(),
        audience,
        title,
        body,
        author,
        createdAt: new Date().toISOString(),
        classId: classRecord?.id,
        className: classRecord?.name ?? (audience === "students" ? "All students" : undefined),
      });
      formElement.reset();
      setTargetClassId(role === "teacher" ? (classes[0]?.id ?? "") : "all");
      setComposerOpen(false);
      toast.success(tr("Announcement published"), {
        description:
          audience === "students"
            ? tr("Students can see it in their announcement feed.")
            : tr("Teachers and administrators can see it in the staff feed."),
      });
    } catch (error) {
      toast.error(
        tr(error instanceof Error ? error.message : tr("Could not publish announcement")),
      );
    } finally {
      setPublishing(false);
    }
  };

  const composerForm = (
    <form onSubmit={submit} className={glass ? "space-y-4" : "mt-3 space-y-4"}>
      <div className="space-y-2">
        <Label className={glass ? "aura-overlay-label" : undefined}>{tr("Channel")}</Label>
        {glass ? (
          <GlassClassSelect
            label={tr("Channel")}
            value={audience}
            onValueChange={(value) => setAudience(value as AnnouncementAudience)}
            disabled={role === "teacher"}
            options={[
              { value: "students", label: tr("Students") },
              ...(role === "admin"
                ? [{ value: "staff", label: tr("Staff · teachers & admins") }]
                : []),
            ]}
          />
        ) : (
          <Select
            value={audience}
            onValueChange={(value) => setAudience(value as AnnouncementAudience)}
            disabled={role === "teacher"}
          >
            <SelectTrigger className={fieldClass}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="students">{tr("Students")}</SelectItem>
              {role === "admin" && (
                <SelectItem value="staff">{tr("Staff · teachers & admins")}</SelectItem>
              )}
            </SelectContent>
          </Select>
        )}
      </div>
      {audience === "students" && (
        <div className="space-y-2">
          <Label className={glass ? "aura-overlay-label" : undefined}>{tr("Audience")}</Label>
          {glass ? (
            <GlassClassSelect
              label={tr("Audience")}
              value={effectiveClassId}
              onValueChange={setTargetClassId}
              options={[
                ...(role === "admin" ? [{ value: "all", label: tr("All students") }] : []),
                ...classes.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
          ) : (
            <Select name="classId" value={effectiveClassId} onValueChange={setTargetClassId}>
              <SelectTrigger className={fieldClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {role === "admin" && <SelectItem value="all">{tr("All students")}</SelectItem>}
                {classes.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="announcement-title" className={glass ? "aura-overlay-label" : undefined}>
          {tr("Title")}
        </Label>
        {glass ? (
          <GlassInput
            id="announcement-title"
            name="title"
            required
            placeholder={tr("What’s new?")}
            size="lg"
            className="aura-overlay-input"
          />
        ) : (
          <Input
            id="announcement-title"
            name="title"
            required
            placeholder={tr("What’s new?")}
            className={fieldClass}
          />
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="announcement-body" className={glass ? "aura-overlay-label" : undefined}>
          {tr("Message")}
        </Label>
        {glass ? (
          <textarea
            id="announcement-body"
            name="body"
            required
            placeholder={tr("Write a clear, friendly update…")}
            className="aura-overlay-textarea min-h-32"
          />
        ) : (
          <Textarea
            id="announcement-body"
            name="body"
            required
            placeholder={tr("Write a clear, friendly update…")}
            className="min-h-32 rounded-xl border-slate-200 bg-white shadow-none"
          />
        )}
      </div>
      {glass ? (
        <GlassButton
          type="submit"
          variant="filled"
          size="lg"
          loading={publishing}
          disabled={publishing}
          icon={<Send className="h-4 w-4" aria-hidden="true" />}
          className="w-full justify-center"
        >
          {audience === "students" ? tr("Publish to students") : tr("Publish to staff")}
        </GlassButton>
      ) : (
        <Button type="submit" disabled={publishing} className="h-11 w-full rounded-xl bg-[#173c5a]">
          <Send className="mr-2 h-4 w-4" />{" "}
          {audience === "students" ? tr("Publish to students") : tr("Publish to staff")}
        </Button>
      )}
    </form>
  );

  return (
    <>
      <PageHeader
        eyebrow={tr("Communication")}
        title={tr("Announcements")}
        body={tr("Student and staff channels are separate.")}
        action={
          glass ? (
            <>
              <GlassButton
                type="button"
                variant="filled"
                size="lg"
                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setComposerOpen(true)}
              >
                {tr("New announcement")}
              </GlassButton>
              <GlassModal
                open={composerOpen}
                onOpenChange={(open) => {
                  if (!publishing) setComposerOpen(open);
                }}
                role="dialog"
                size="lg"
                className="aura-glass-overlay-modal"
              >
                <GlassModal.Header>
                  <GlassModal.Title className="font-serif font-normal">
                    {tr("Create announcement")}
                  </GlassModal.Title>
                  <GlassModal.Close
                    aria-label={tr("Close")}
                    data-side="far"
                    disabled={publishing}
                  />
                </GlassModal.Header>
                <GlassModal.Body className="aura-overlay-body">{composerForm}</GlassModal.Body>
              </GlassModal>
            </>
          ) : (
            <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
              <DialogTrigger asChild>
                <Button className="h-11 rounded-full bg-[#173c5a] px-5">
                  <Plus className="mr-2 h-4 w-4" /> {tr("New announcement")}
                </Button>
              </DialogTrigger>
              <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="font-serif text-2xl font-normal">
                    {tr("Create announcement")}
                  </DialogTitle>
                </DialogHeader>
                {composerForm}
              </DialogContent>
            </Dialog>
          )
        }
      />

      <PaginatedDataSection
        title={tr("Announcement feed")}
        total={visible.length}
        initialCount={4}
        emptyLabel="No announcements in this channel yet"
        controls={
          glass ? (
            <div className="portal-filter-bar">
              <GlassSegmentedControl
                size="sm"
                aria-label={tr("Channel")}
                value={filter}
                onValueChange={(value) => setFilter(value as "all" | AnnouncementAudience)}
                items={[
                  { value: "all", label: tr("All") },
                  { value: "students", label: tr("Students") },
                  { value: "staff", label: tr("Staff") },
                ]}
                className="portal-segmented-filter"
              />
            </div>
          ) : (
            <div className="flex rounded-xl bg-slate-100 p-1 sm:w-fit">
              {(["all", "students", "staff"] as const).map((value) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => setFilter(value)}
                  className={`flex-1 rounded-lg px-3 py-2 text-[10px] font-semibold sm:flex-none ${filter === value ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"}`}
                >
                  {tr(value === "all" ? "All" : value === "students" ? "Students" : "Staff")}
                </button>
              ))}
            </div>
          )
        }
        renderContent={(visibleCount) => (
          <>
            {visible.slice(0, visibleCount).map((post) => (
              <article
                data-record-reveal
                key={post.id}
                className="flex gap-4 border-b border-slate-100 py-5 last:border-0"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${post.audience === "students" ? "bg-orange-100 text-orange-700" : "bg-sky-100 text-sky-700"}`}
                >
                  {post.audience === "students" ? (
                    <Megaphone className="h-5 w-5" />
                  ) : (
                    <Bell className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-800">{post.title}</h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase ${post.audience === "students" ? "bg-orange-100 text-orange-700" : "bg-sky-100 text-sky-700"}`}
                    >
                      {tr(post.audience === "students" ? "Students" : "Staff")}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{post.body}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-medium text-sky-700">{post.author}</span>
                    <span>·</span>
                    <span>{post.className ?? tr("All staff")}</span>
                    <span>·</span>
                    <span>{tr(relativeDate(intlLocale, post.createdAt))}</span>
                  </div>
                </div>
              </article>
            ))}
          </>
        )}
      />
    </>
  );
}
