import { useState } from "react";
import { CalendarDays, Plus, VideoOff, ArrowLeft, Search, Download, Maximize2 } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { useStudentView } from "@/hooks/use-student-view";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useExams, readExams, writeExam, type Exam } from "@/lib/exams/local-store";
import type { ClassRecord, StudentRecord } from "@/lib/portal-data";
import { ExamScheduler } from "./ExamScheduler";
import { StudentExamSetup } from "./StudentExamSetup";
import { ExamStatus, LocalNotice, useExamCopy } from "./shared";
import "./exams.css";

function ExamLog({ exam }: { exam: Exam }) {
  const { t, locale } = useExamCopy();
  const [query, setQuery] = useState("");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const events = exam.events.filter(
    (e) =>
      (!errorsOnly || e.level === "error") &&
      `${e.code} ${e.source} ${exam.students.find((s) => s.id === e.studentId)?.name ?? ""}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(exam.events, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `exam-${exam.id}-events.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="exam-log">
      <h3>{t("Full event log", "Полный журнал событий")}</h3>
      <p>
        {t(
          "Session, device and connection events · retained for 30 days after the exam.",
          "События экзамена, устройств и подключения · доступны 30 дней после экзамена.",
        )}
      </p>
      <div className="exam-actions">
        <label className="exam-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search code or student", "Код события или студент")}
          />
        </label>
        <label className="exam-check">
          <input
            type="checkbox"
            checked={errorsOnly}
            onChange={(e) => setErrorsOnly(e.target.checked)}
          />
          {t("Errors only", "Только ошибки")}
        </label>
        <button onClick={download}>
          <Download size={16} />
          {t("Export full log", "Скачать полный журнал")}
        </button>
      </div>
      <div className="exam-log-rows">
        {events.length ? (
          [...events].reverse().map((e) => (
            <div key={e.id} className={e.level === "error" ? "exam-error" : ""}>
              <time>{new Date(e.at).toLocaleString(locale)}</time>
              <code>{e.code}</code>
              <span>
                {exam.students.find((s) => s.id === e.studentId)?.name ?? t("Session", "Экзамен")} ·{" "}
                {e.source}
              </span>
            </div>
          ))
        ) : (
          <p>{t("No events match this filter.", "Нет событий по выбранному фильтру.")}</p>
        )}
      </div>
    </section>
  );
}
export function ExamWorkspace({
  classes,
  students,
}: {
  classes: ClassRecord[];
  students: StudentRecord[];
}) {
  const { user, demoMode } = useAuth();
  const { t, locale } = useExamCopy();
  const { exams, storageError } = useExams(demoMode);
  const [editor, setEditor] = useState<Exam | "new" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<"ended" | "cancelled" | null>(null);
  const visible = exams.filter(
    (e) => user?.role === "admin" || classes.some((c) => c.id === e.classId),
  );
  const exam = visible.find((e) => e.id === selected);
  const change = (status: Exam["status"]) => {
    if (!exam) return;
    try {
      const current = readExams(demoMode).find((e) => e.id === exam.id);
      if (!current) return;
      if (
        status === "open" &&
        readExams(demoMode).filter((e) => e.status === "open" && e.id !== exam.id).length >= 3
      ) {
        setError(
          t(
            "Three rooms are already open. End one before opening another.",
            "Уже открыты три комнаты. Завершите один экзамен, чтобы открыть другой.",
          ),
        );
        return;
      }
      const at = new Date().toISOString();
      writeExam(demoMode, {
        ...current,
        status,
        ...(status === "open" ? { startsAt: at } : { endedAt: at }),
        events: [
          ...current.events,
          {
            id: crypto.randomUUID(),
            at,
            code: `ROOM_${status.toUpperCase()}`,
            source: "session",
            level: "info",
          },
        ],
      });
      setConfirmation(null);
      setError("");
    } catch {
      setError(
        t(
          "Could not save the change in this browser.",
          "Не удалось сохранить изменение в браузере.",
        ),
      );
    }
  };
  return (
    <section className="exam-workspace">
      <header className="exam-heading">
        <div>
          <span className="exam-eyebrow">AURA · {t("EXAMS", "ЭКЗАМЕНЫ")}</span>
          <h1>
            {exam
              ? exam.title
              : t("A moment to show what you know.", "Время показать, чему вы научились.")}
          </h1>
          <p>
            {t(
              "A clear view. A calm start. Everyone together.",
              "Всё видно. Спокойное начало. Все вместе.",
            )}
          </p>
        </div>
        {!exam && (
          <button
            className="exam-primary"
            disabled={!classes.length}
            onClick={() => setEditor("new")}
          >
            <Plus size={18} />
            {t("Schedule exam", "Запланировать экзамен")}
          </button>
        )}
      </header>
      <LocalNotice />
      {(storageError || error) && (
        <p className="exam-error" role="alert">
          {error ||
            t(
              "Local exam data could not be loaded. Browser storage may be unavailable.",
              "Не удалось загрузить экзамены. Хранилище браузера может быть недоступно.",
            )}
        </p>
      )}
      {exam ? (
        <>
          <div className="exam-actions">
            <button
              onClick={() => {
                setSelected(null);
                setFocus(null);
              }}
            >
              <ArrowLeft size={16} />
              {t("All exams", "Все экзамены")}
            </button>
            <ExamStatus exam={exam} />
            <span>
              {exam.className} · {exam.resolution} · {exam.fps} FPS
            </span>
            {exam.status === "scheduled" && (
              <>
                <button onClick={() => setEditor(exam)}>{t("Edit", "Изменить")}</button>
                <button className="exam-primary" onClick={() => change("open")}>
                  {t("Open room locally", "Открыть комнату локально")}
                </button>
                <button onClick={() => setConfirmation("cancelled")}>
                  {t("Cancel exam", "Отменить экзамен")}
                </button>
              </>
            )}
            {exam.status === "open" && (
              <button onClick={() => setConfirmation("ended")}>
                {t("End exam", "Завершить экзамен")}
              </button>
            )}
          </div>
          <div className="exam-monitor-caption">
            <span>
              {exam.students.length} {t("expected", "участников")}
            </span>
            <span>{t("No video service connected", "Видеосервис не подключён")}</span>
          </div>
          <div className="exam-monitor-grid">
            {exam.students.map((s) => (
              <button
                key={s.id}
                className={`exam-feed ${focus === s.id ? "exam-feed-focused" : ""}`}
                onClick={() => setFocus(focus === s.id ? null : s.id)}
                aria-pressed={focus === s.id}
              >
                <span className="exam-feed-top">
                  {s.name}
                  <Maximize2 size={16} />
                </span>
                <VideoOff size={30} strokeWidth={1} />
                <span>{t("Awaiting video connection", "Ожидание видеоподключения")}</span>
              </button>
            ))}
          </div>
          <ExamLog exam={exam} />
        </>
      ) : (
        <>
          <div className="exam-actions">
            <button aria-pressed={!history} onClick={() => setHistory(false)}>
              {t("Upcoming & open", "Предстоящие и открытые")}
            </button>
            <button aria-pressed={history} onClick={() => setHistory(true)}>
              {t("History · 30 days", "История · 30 дней")}
            </button>
          </div>
          <div className="exam-list">
            {visible
              .filter((e) => history === ["ended", "cancelled"].includes(e.status))
              .map((e) => (
                <button className="exam-session-card" key={e.id} onClick={() => setSelected(e.id)}>
                  <CalendarDays size={26} />
                  <div>
                    <h2>{e.title}</h2>
                    <p>
                      {e.className} · {new Date(e.startsAt).toLocaleString(locale)} · {e.minutes}{" "}
                      {t("min", "мин")}
                    </p>
                    <small>
                      {e.students.length}/10 · {e.resolution} · {e.fps} FPS
                    </small>
                  </div>
                  <ExamStatus exam={e} />
                </button>
              ))}
          </div>
          {!visible.some((e) => history === ["ended", "cancelled"].includes(e.status)) && (
            <div className="exam-empty">
              <CalendarDays size={42} strokeWidth={1} />
              <h2>
                {history
                  ? t("A fresh page.", "Пока чистый лист.")
                  : t("Make room for the next milestone.", "Запланируйте следующий важный шаг.")}
              </h2>
              <p>
                {history
                  ? t(
                      "Completed exams will appear here for 30 days.",
                      "Завершённые экзамены будут доступны здесь 30 дней.",
                    )
                  : t(
                      "Schedule an exam, choose a cohort, and adjust the student list.",
                      "Запланируйте экзамен, выберите группу и настройте список студентов.",
                    )}
              </p>
            </div>
          )}
        </>
      )}
      <Dialog
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
      >
        <DialogContent className="exam-dialog !max-w-3xl" closeLabel={t("Close", "Закрыть")}>
          <DialogTitle>{t("Schedule an exam", "Запланировать экзамен")}</DialogTitle>
          <DialogDescription>
            {t(
              "Choose when, who and how. Saved in this browser for now.",
              "Выберите время, участников и формат. Пока данные сохраняются в этом браузере.",
            )}
          </DialogDescription>
          {editor && (
            <ExamScheduler
              key={editor === "new" ? "new" : editor.id}
              classes={classes}
              students={students}
              initial={editor === "new" ? undefined : editor}
              demo={demoMode}
              onClose={() => setEditor(null)}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(confirmation)}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
      >
        <DialogContent className="exam-dialog">
          <DialogTitle>{t("Close this exam?", "Закрыть этот экзамен?")}</DialogTitle>
          <DialogDescription>
            {t(
              "Students can no longer enter this room. Its history remains available for 30 days.",
              "Студенты больше не смогут войти. История останется доступной 30 дней.",
            )}
          </DialogDescription>
          <div className="exam-actions">
            <button onClick={() => setConfirmation(null)}>
              {t("Keep open", "Оставить открытым")}
            </button>
            <button className="exam-primary" onClick={() => confirmation && change(confirmation)}>
              {t("Close exam", "Закрыть экзамен")}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
export function StudentExamOverview() {
  const { user, readOnly } = useStudentView();
  const { demoMode } = useAuth();
  const { t, locale } = useExamCopy();
  const { exams, storageError } = useExams(demoMode);
  const [selected, setSelected] = useState<string | null>(null);
  const mine = exams.filter(
    (e) => e.students.some((s) => s.id === user?.id) && !["cancelled", "ended"].includes(e.status),
  );
  const exam = mine.find((e) => e.id === selected);
  return (
    <section className="exam-student-widget">
      <div className="exam-student-widget-heading">
        <span className="exam-eyebrow">{t("YOUR NEXT CHAPTER", "ВАШ СЛЕДУЮЩИЙ ШАГ")}</span>
        <CalendarDays size={22} />
      </div>
      <h2>{t("Exams", "Экзамены")}</h2>
      {storageError ? (
        <p role="alert">
          {t(
            "Exam information is unavailable in this browser.",
            "Информация об экзаменах недоступна в этом браузере.",
          )}
        </p>
      ) : mine.length ? (
        mine.map((e) => (
          <button
            key={e.id}
            disabled={readOnly}
            className="exam-student-session"
            onClick={() => setSelected(e.id)}
          >
            <span>
              <strong>{e.title}</strong>
              <small>
                {new Date(e.startsAt).toLocaleString(locale)} · {e.minutes} {t("min", "мин")}
              </small>
            </span>
            <span>{t("Prepare →", "Подготовиться →")}</span>
          </button>
        ))
      ) : (
        <p>
          {t(
            "Your next exam will appear here once it is scheduled.",
            "Следующий экзамен появится здесь, когда его запланируют.",
          )}
        </p>
      )}
      {readOnly && (
        <small>
          {t(
            "Student preview · setup is available to the student",
            "Просмотр студента · подготовка доступна самому студенту",
          )}
        </small>
      )}
      <Dialog
        open={Boolean(exam)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          className="exam-dialog exam-setup-dialog !max-w-3xl"
          closeLabel={t("Close setup", "Закрыть подготовку")}
        >
          <DialogTitle>{exam?.title}</DialogTitle>
          <DialogDescription>
            {t(
              "Camera first. Instructions next. Start when you are ready.",
              "Сначала камера, затем инструкции. Начните, когда будете готовы.",
            )}
          </DialogDescription>
          {exam && !readOnly && (
            <StudentExamSetup
              key={exam.id}
              exam={exam}
              studentId={user?.id ?? ""}
              demo={demoMode}
              onClose={() => setSelected(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
