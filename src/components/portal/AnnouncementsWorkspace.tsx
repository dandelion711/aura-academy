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
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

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

  const [audience, setAudience] = useState<AnnouncementAudience>("students");
  const [filter, setFilter] = useState<"all" | AnnouncementAudience>("all");
  const [composerOpen, setComposerOpen] = useState(false);
  const visible = announcements.filter((item) => filter === "all" || item.audience === filter);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const title = String(form.get("title") ?? "").trim();
    const body = String(form.get("body") ?? "").trim();
    const classId = audience === "students" ? String(form.get("classId") ?? "all") : undefined;
    if (!title || !body) return toast.error(tr("Add a title and message"));
    const classRecord = classes.find((item) => item.id === classId);
    if (role === "teacher" && !classRecord)
      return toast.error(tr("Choose one of your assigned cohorts"));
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
    }
  };

  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {tr("Communication")}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {tr("Announcements")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {tr(
              "Student updates and internal staff notices stay in separate channels, so each audience sees only what is relevant.",
            )}
          </p>
        </div>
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
              <DialogDescription>
                {role === "teacher"
                  ? tr("Publish an update for your students.")
                  : tr("Publish to students or the staff team.")}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="mt-3 space-y-4">
              <div className="space-y-2">
                <Label>{tr("Channel")}</Label>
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
              </div>
              {audience === "students" && (
                <div className="space-y-2">
                  <Label>{tr("Audience")}</Label>
                  <Select name="classId" defaultValue={role === "teacher" ? classes[0]?.id : "all"}>
                    <SelectTrigger className={fieldClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {role === "admin" && (
                        <SelectItem value="all">{tr("All students")}</SelectItem>
                      )}
                      {classes.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="announcement-title">{tr("Title")}</Label>
                <Input
                  id="announcement-title"
                  name="title"
                  required
                  placeholder={tr("What’s new?")}
                  className={fieldClass}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="announcement-body">{tr("Message")}</Label>
                <Textarea
                  id="announcement-body"
                  name="body"
                  required
                  placeholder={tr("Write a clear, friendly update…")}
                  className="min-h-32 rounded-xl border-slate-200 bg-white shadow-none"
                />
              </div>
              <Button type="submit" className="h-11 w-full rounded-xl bg-[#173c5a]">
                <Send className="mr-2 h-4 w-4" />{" "}
                {audience === "students" ? tr("Publish to students") : tr("Publish to staff")}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <PaginatedDataSection
        title={tr("Announcement feed")}
        description={tr("Student and staff channels")}
        total={visible.length}
        initialCount={4}
        emptyLabel="No announcements in this channel yet"
        controls={
          <div className="flex rounded-xl bg-slate-100 p-1 sm:w-fit">
            {(["all", "students", "staff"] as const).map((value) => (
              <button
                type="button"
                key={value}
                onClick={() => setFilter(value)}
                className={`flex-1 rounded-lg px-3 py-2 text-[10px] font-semibold capitalize sm:flex-none ${filter === value ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"}`}
              >
                {value}
              </button>
            ))}
          </div>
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
                    <h2 className="text-sm font-semibold">{post.title}</h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase ${post.audience === "students" ? "bg-orange-100 text-orange-700" : "bg-sky-100 text-sky-700"}`}
                    >
                      {post.audience}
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
