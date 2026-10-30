import { useEffect, useState } from "react";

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
    .map((e): Exam =>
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
export function writeExam(demo: boolean, exam: Exam) {
  const existing = readExams(demo);
  window.localStorage.setItem(
    key(demo),
    JSON.stringify([...existing.filter((e) => e.id !== exam.id), exam]),
  );
  window.dispatchEvent(new Event(changed));
}
export function addExamEvent(
  demo: boolean,
  id: string,
  code: string,
  source: ExamEvent["source"] = "session",
  level: ExamEvent["level"] = "info",
  studentId?: string,
) {
  const exam = readExams(demo).find((e) => e.id === id);
  if (!exam) return;
  writeExam(demo, {
    ...exam,
    events: [
      ...exam.events,
      { id: crypto.randomUUID(), at: new Date().toISOString(), code, source, level, studentId },
    ],
  });
}
export function useExams(demo: boolean) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const refresh = () => {
      try {
        setExams(readExams(demo));
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    };
    refresh();
    window.addEventListener(changed, refresh);
    window.addEventListener("storage", refresh);
    const interval = window.setInterval(refresh, 30000);
    return () => {
      window.removeEventListener(changed, refresh);
      window.removeEventListener("storage", refresh);
      clearInterval(interval);
    };
  }, [demo]);
  return { exams: exams.sort((a, b) => a.startsAt.localeCompare(b.startsAt)), storageError };
}
// Local persistence is a stage-1 adapter, not an authorization boundary. Step 2
// replaces it with authenticated storage, server retention and media transport.
