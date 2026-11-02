import { ExamButton, ExamInput, ExamSwitch, ExamMaterial } from "./ExamControls";
import { OverviewWidgetMaterial } from "../portal/OverviewWidgetMaterial";
import { ExamMedia } from "./ExamMedia";
import { useState } from "react";
import { CalendarDays, Plus, ArrowLeft, Search, Download } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { useStudentView } from "@/hooks/use-student-view";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useExams, writeExam, type Exam } from "@/lib/exams/local-store";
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
          <ExamInput
            aria-label={t("Search code or student", "Код события или студент")}
            value={query}
            onValueChange={setQuery}
            placeholder={t("Search code or student", "Код события или студент")}
          />
        </label>
        <label className="exam-check">
          <ExamSwitch
            checked={errorsOnly}
            onCheckedChange={setErrorsOnly}
            label={t("Errors only", "Только ошибки")}
          />
          {t("Errors only", "Только ошибки")}
        </label>
        <ExamButton onClick={download}>
          <Download size={16} />
          {t("Export full log", "Скачать полный журнал")}
        </ExamButton>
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
  const { exams, storageError } = useExams(demoMode, true);
  const [editor, setEditor] = useState<Exam | "new" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const [history, setHistory] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<"ended" | "cancelled" | null>(null);
  const visible = exams.filter(
    (e) => user?.role === "admin" || classes.some((c) => c.id === e.classId),
  );
  const exam = visible.find((e) => e.id === selected);
  const change = async (status: Exam["status"]) => {
    if (!exam) return;
    try {
      const current = exam;
      if (!current) return;
      if (
        status === "open" &&
        exams.filter((e) => e.status === "open" && e.id !== exam.id).length >= 3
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
      await writeExam(demoMode, {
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
          "Could not save the change. Check your connection and try again.",
          "Не удалось сохранить изменение. Проверьте подключение и повторите.",
        ),
      );
    }
  };
  return (
    <section className="exam-workspace">
      <ExamMaterial />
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
          <ExamButton
            className="exam-primary"
            disabled={!classes.length}
            onClick={() => setEditor("new")}
          >
            <Plus size={18} />
            {t("Schedule exam", "Запланировать экзамен")}
          </ExamButton>
        )}
      </header>
      <LocalNotice />
      {(storageError || error) && (
        <p className="exam-error" role="alert">
          {error ||
            t(
              "Exam information could not be loaded. Check your connection and try again.",
              "Не удалось загрузить экзамены. Проверьте подключение и повторите.",
            )}
        </p>
      )}
      {exam ? (
        <>
          <div className="exam-actions">
            <ExamButton
              onClick={() => {
                setSelected(null);
              }}
            >
              <ArrowLeft size={16} />
              {t("All exams", "Все экзамены")}
            </ExamButton>
            <ExamStatus exam={exam} />
            <span>
              {exam.className} · {exam.resolution} · {exam.fps} FPS
            </span>
            {exam.status === "scheduled" && (
              <>
                <ExamButton onClick={() => setEditor(exam)}>{t("Edit", "Изменить")}</ExamButton>
                <ExamButton className="exam-primary" onClick={() => change("open")}>
                  {t("Open room", "Открыть комнату")}
                </ExamButton>
                <ExamButton onClick={() => setConfirmation("cancelled")}>
                  {t("Cancel exam", "Отменить экзамен")}
                </ExamButton>
              </>
            )}
            {exam.status === "open" && (
              <ExamButton onClick={() => setConfirmation("ended")}>
                {t("End exam", "Завершить экзамен")}
              </ExamButton>
            )}
          </div>
          <div className="exam-monitor-caption">
            <span>
              {exam.students.length} {t("expected", "участников")}
            </span>
            <span>{t("Camera connection overview", "Обзор подключения камер")}</span>
          </div>
          <ExamMedia exam={exam} demo={demoMode} />
          <ExamLog exam={exam} />
        </>
      ) : (
        <>
          <div className="exam-actions">
            <ExamButton aria-pressed={!history} onClick={() => setHistory(false)}>
              {t("Upcoming & open", "Предстоящие и открытые")}
            </ExamButton>
            <ExamButton aria-pressed={history} onClick={() => setHistory(true)}>
              {t("History · 30 days", "История · 30 дней")}
            </ExamButton>
          </div>
          <div className="exam-list">
            {visible
              .filter((e) => history === ["ended", "cancelled"].includes(e.status))
              .map((e) => (
                <ExamButton
                  className="exam-session-card"
                  key={e.id}
                  onClick={() => setSelected(e.id)}
                >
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
                </ExamButton>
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
          <ExamMaterial />
          <DialogTitle>{t("Schedule an exam", "Запланировать экзамен")}</DialogTitle>
          <DialogDescription>
            {t(
              "Choose when, who and how. Shared with the exam participants.",
              "Выберите время, участников и формат. Данные доступны участникам экзамена.",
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
          <ExamMaterial />
          <DialogTitle>{t("Close this exam?", "Закрыть этот экзамен?")}</DialogTitle>
          <DialogDescription>
            {t(
              "Students can no longer enter this room. Its history remains available for 30 days.",
              "Студенты больше не смогут войти. История останется доступной 30 дней.",
            )}
          </DialogDescription>
          <div className="exam-actions">
            <ExamButton onClick={() => setConfirmation(null)}>
              {t("Keep open", "Оставить открытым")}
            </ExamButton>
            <ExamButton
              className="exam-primary"
              onClick={() => confirmation && change(confirmation)}
            >
              {t("Close exam", "Закрыть экзамен")}
            </ExamButton>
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
    (e) =>
      e.students.some((s) => s.id === user?.id) &&
      ["scheduled", "open"].includes(e.status) &&
      Date.parse(e.startsAt) + e.minutes * 60000 > Date.now(),
  );
  const exam = mine.find((e) => e.id === selected);
  if (!mine.length) return null;
  return (
    <section className="exam-student-widget">
      <OverviewWidgetMaterial />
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
          <ExamButton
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
          </ExamButton>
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
          <ExamMaterial />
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
