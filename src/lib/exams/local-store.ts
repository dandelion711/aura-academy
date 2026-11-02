import { useEffect, useState } from "react";
import { canUseSupabase, supabase } from "../supabase";

export type ExamEvent = {
  id: string;
  at: string;
  source: "session" | "device" | "network";
  level: "info" | "error";
  code: string;
  studentId?: string;
};
export type Exam = {
  id: string;
  title: string;
  classId: string;
  className: string;
  teacherIds: string[];
  students: { id: string; name: string }[];
  startsAt: string;
  minutes: number;
  resolution: "720p" | "1080p";
  fps: 20 | 30;
  format: "paper" | "computer";
  notices: string;
  status: "scheduled" | "open" | "ended" | "cancelled";
  endedAt?: string;
  events: ExamEvent[];
};
const changed = "aura-exams-changed";
const key = (demo: boolean) =>
  `aura-exams-v1:${demo ? "preview" : (import.meta.env.VITE_SUPABASE_URL ?? "local")}`;
export function readExams(demo: boolean): Exam[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(key(demo));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("INVALID_LOCAL_DATA");
  const now = Date.now();
  const retained = (parsed as Exam[])
    .filter((e) => {
      if (!e.id || !Array.isArray(e.events) || !Array.isArray(e.students))
        throw new Error("INVALID_LOCAL_DATA");
      return (
        now <
        new Date(e.endedAt ?? e.startsAt).getTime() +
          (e.endedAt ? 0 : e.minutes * 60000) +
          30 * 86400000
      );
    })
    .map(
      (e): Exam =>
        e.status === "open" && now >= new Date(e.startsAt).getTime() + e.minutes * 60000
          ? {
              ...e,
              status: "ended",
              endedAt: new Date(new Date(e.startsAt).getTime() + e.minutes * 60000).toISOString(),
            }
          : e,
    );
  if (JSON.stringify(retained) !== raw)
    window.localStorage.setItem(key(demo), JSON.stringify(retained));
  return retained;
}
export async function examRequest(
  action: string,
  exam?: Exam,
  id?: string,
  event?: Record<string, unknown>,
) {
  if (!supabase || !canUseSupabase()) throw new Error("Sign in to manage exams");
  const { data, error } =
    action === "list"
      ? await supabase.rpc("portal_live_exam_list", {
          p_include_history: event?.includeHistory === true,
        })
      : await supabase.rpc("live_exam_api", {
          p_action: action,
          p_exam: exam ?? null,
          p_id: id ?? null,
          p_event: event ?? null,
        });
  if (error) throw new Error(error.message);
  return data;
}
export async function writeExam(demo: boolean, exam: Exam) {
  if (!demo) {
    await examRequest(exam.status === "scheduled" ? "save" : "transition", exam, exam.id);
    window.dispatchEvent(new Event(changed));
    return;
  }
  const existing = readExams(demo);
  window.localStorage.setItem(
    key(demo),
    JSON.stringify([...existing.filter((e) => e.id !== exam.id), exam]),
  );
  window.dispatchEvent(new Event(changed));
}
export async function addExamEvent(
  demo: boolean,
  id: string,
  code: string,
  source: ExamEvent["source"] = "session",
  level: ExamEvent["level"] = "info",
  studentId?: string,
) {
  if (!demo) {
    const uid = (await supabase!.auth.getSession()).data.session?.user.id;
    try {
      await examRequest("event", undefined, id, { code, source, level });
    } catch (error) {
      const pending = JSON.parse(sessionStorage.getItem("aura-exam-outbox") ?? "[]");
      sessionStorage.setItem(
        "aura-exam-outbox",
        JSON.stringify(
          [...pending, { uid, id, event: { code, source, level }, at: Date.now() }].slice(-500),
        ),
      );
      throw error;
    }
    window.dispatchEvent(new Event(changed));
    return;
  }
  const exam = readExams(demo).find((e) => e.id === id);
  if (!exam) return;
  await writeExam(demo, {
    ...exam,
    events: [
      ...exam.events,
      { id: crypto.randomUUID(), at: new Date().toISOString(), code, source, level, studentId },
    ],
  });
}
export function useExams(demo: boolean, includeHistory = false) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    let active = true;
    let sequence = 0;
    const refresh = async () => {
      const request = ++sequence;
      try {
        if (!demo) {
          const uid = (await supabase!.auth.getSession()).data.session?.user.id;
          const pending = JSON.parse(sessionStorage.getItem("aura-exam-outbox") ?? "[]");
          const remaining = [];
          for (const item of pending) {
            if (item.uid !== uid || Date.now() - item.at > 30 * 86400000) continue;
            try {
              await examRequest("event", undefined, item.id, item.event);
            } catch {
              remaining.push(item);
            }
          }
          sessionStorage.setItem("aura-exam-outbox", JSON.stringify(remaining));
        }
        const data = demo
          ? readExams(true)
          : await examRequest("list", undefined, undefined, { includeHistory });
        if (!active || request !== sequence) return;
        setExams(data);
        setStorageError(false);
      } catch {
        if (active && request === sequence) setStorageError(true);
      }
    };
    refresh();
    const auth = !demo
      ? supabase?.auth.onAuthStateChange(() => {
          setExams([]);
          void refresh();
        })
      : undefined;
    window.addEventListener(changed, refresh);
    window.addEventListener("storage", refresh);
    const interval = window.setInterval(refresh, demo ? 30000 : 5000);
    return () => {
      active = false;
      auth?.data.subscription.unsubscribe();
      window.removeEventListener(changed, refresh);
      window.removeEventListener("storage", refresh);
      clearInterval(interval);
    };
  }, [demo, includeHistory]);
  return { exams: exams.sort((a, b) => a.startsAt.localeCompare(b.startsAt)), storageError };
}
// Preview data stays local; live accounts always use the authorized backend.
