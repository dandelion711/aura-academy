import { useEffect, useState, type FormEvent } from "react";
import type { ClassRecord, StudentRecord } from "@/lib/portal-data";
import { examRequest, readExams, writeExam, type Exam } from "@/lib/exams/local-store";
import { useExamCopy } from "./shared";

export function ExamScheduler({
  classes,
  students,
  initial,
  demo,
  onClose,
}: {
  classes: ClassRecord[];
  students: StudentRecord[];
  initial?: Exam;
  demo: boolean;
  onClose: () => void;
}) {
  const { t } = useExamCopy();
  const [classId, setClassId] = useState(initial?.classId ?? classes[0]?.id ?? "");
  const cohort = classes.find((c) => c.id === classId);
  const [selected, setSelected] = useState(
    initial?.students.map((s) => s.id) ?? cohort?.studentIds ?? [],
  );
  const [search, setSearch] = useState("");
  const [directory, setDirectory] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (demo || search.trim().length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      void examRequest("directory", undefined, undefined, { query: search })
        .then((found) => {
          if (active)
            setDirectory((old) => [
              ...old.filter((s) => !found.some((n: { id: string }) => n.id === s.id)),
              ...found,
            ]);
        })
        .catch(() => {
          if (active)
            setError(
              t(
                "Could not search students. Try again.",
                "Не удалось найти студентов. Повторите поиск.",
              ),
            );
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, demo]);
  const availableStudents = [
    ...students,
    ...directory.filter((s) => !students.some((n) => n.id === s.id)),
  ];
  const [error, setError] = useState("");
  const local = initial
    ? new Date(
        new Date(initial.startsAt).getTime() -
          new Date(initial.startsAt).getTimezoneOffset() * 60000,
      )
        .toISOString()
        .slice(0, 16)
    : "";
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const start = new Date(String(data.get("start")));
    const minutes = Number(data.get("minutes"));
    const title = String(data.get("title")).trim();
    if (!cohort || !title || !Number.isFinite(start.getTime()) || ![60, 75, 90].includes(minutes)) {
      setError(t("Add a title, cohort and valid date.", "Укажите название, группу и дату."));
      return;
    }
    if (!selected.length || selected.length > 10) {
      setError(t("Choose between 1 and 10 students.", "Выберите от 1 до 10 студентов."));
      return;
    }
    const roster = selected
      .map(
        (id) =>
          availableStudents.find((s) => s.id === id) ?? initial?.students.find((s) => s.id === id),
      )
      .filter((s): s is { id: string; name: string } => Boolean(s));
    if (roster.length !== selected.length) {
      setError(
        t(
          "Some students are unavailable. Update the roster.",
          "Некоторые студенты недоступны. Обновите список.",
        ),
      );
      return;
    }
    try {
      const end = start.getTime() + minutes * 60000;
      const overlapping = (demo ? readExams(true) : []).filter(
        (e) => e.id !== initial?.id && !["cancelled", "ended"].includes(e.status),
      );
      const points = [
        { at: start.getTime(), n: 1 },
        { at: end, n: -1 },
        ...overlapping.flatMap((e) => [
          { at: new Date(e.startsAt).getTime(), n: 1 },
          { at: new Date(e.startsAt).getTime() + e.minutes * 60000, n: -1 },
        ]),
      ].sort((a, b) => a.at - b.at || a.n - b.n);
      let count = 0;
      if (
        points.some((p) => {
          count += p.n;
          return p.at >= start.getTime() && p.at < end && count > 3;
        })
      ) {
        setError(
          t(
            "Three exams already overlap this time. Choose another time.",
            "В это время уже идут три экзамена. Выберите другое время.",
          ),
        );
        return;
      }
      setSaving(true);
      await writeExam(demo, {
        ...initial,
        id: initial?.id ?? crypto.randomUUID(),
        title,
        classId,
        className: cohort.name,
        teacherIds: cohort.teacherIds,
        students: roster.map((s) => ({ id: s.id, name: s.name })),
        startsAt: start.toISOString(),
        minutes,
        format: data.get("format") as Exam["format"],
        resolution: data.get("resolution") as Exam["resolution"],
        fps: Number(data.get("fps")) as Exam["fps"],
        notices: String(data.get("notices")).trim(),
        status: "scheduled",
        events: [
          ...(initial?.events ?? []),
          {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            code: initial ? "EXAM_UPDATED" : "EXAM_SCHEDULED",
            source: "session",
            level: "info",
          },
        ],
      });
      onClose();
    } catch (cause) {
      setSaving(false);
      setError(
        cause instanceof Error
          ? cause.message
          : t("Could not save the exam. Try again.", "Не удалось сохранить экзамен. Повторите."),
      );
    }
  };
  return (
    <form onSubmit={save} className="exam-form">
      <div className="exam-form-grid">
        <label>
          {t("Exam title", "Название экзамена")}
          <input
            name="title"
            defaultValue={initial?.title}
            required
            maxLength={120}
            placeholder={t("End-of-term exam", "Итоговый экзамен")}
          />
        </label>
        <label>
          {t("Cohort", "Группа")}
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSelected(classes.find((c) => c.id === e.target.value)?.studentIds ?? []);
            }}
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Start · your time zone", "Начало · ваш часовой пояс")}
          <input type="datetime-local" name="start" required defaultValue={local} />
          <small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
        </label>
        <label>
          {t("Duration", "Длительность")}
          <select name="minutes" defaultValue={initial?.minutes ?? 90}>
            {[60, 75, 90].map((n) => (
              <option key={n} value={n}>
                {n} {t("minutes", "минут")}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Exam format", "Формат экзамена")}
          <select name="format" defaultValue={initial?.format ?? "paper"}>
            <option value="paper">{t("On paper", "На бумаге")}</option>
            <option value="computer">{t("On a computer", "На компьютере")}</option>
          </select>
        </label>
        <div className="exam-form-grid">
          <label>
            {t("Camera quality", "Качество камеры")}
            <select name="resolution" defaultValue={initial?.resolution ?? "720p"}>
              <option>720p</option>
              <option>1080p</option>
            </select>
          </label>
          <label>
            {t("Frame rate", "Частота кадров")}
            <select name="fps" defaultValue={initial?.fps ?? 20}>
              <option value="20">20 FPS</option>
              <option value="30">30 FPS</option>
            </select>
          </label>
        </div>
      </div>
      <fieldset>
        <legend>
          {t("Students", "Студенты")} · {selected.length}/10
        </legend>
        <p>
          {t(
            "The cohort is selected first. Remove students or add others from the available portal directory.",
            "Сначала выбраны студенты группы. Уберите лишних или добавьте других из доступного списка портала.",
          )}
        </p>
        <input
          aria-label={t("Find a student", "Найти студента")}
          placeholder={t("Find a student…", "Найти студента…")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="exam-roster-picker">
          {availableStudents
            .filter((s) => s.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
            .map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={(e) =>
                    setSelected((old) =>
                      e.target.checked ? [...old, s.id] : old.filter((id) => id !== s.id),
                    )
                  }
                />
                <span>
                  {s.name}
                  <small>
                    {cohort?.studentIds.includes(s.id)
                      ? t("In this cohort", "В этой группе")
                      : t("Additional student", "Дополнительный участник")}
                  </small>
                </span>
              </label>
            ))}
        </div>
      </fieldset>
      <label>
        {t("Exam notices", "Инструкции к экзамену")}
        <textarea
          name="notices"
          rows={4}
          maxLength={4000}
          defaultValue={initial?.notices}
          placeholder={t(
            "Allowed materials, breaks, and how to ask for help…",
            "Разрешённые материалы, перерывы и способы обратиться за помощью…",
          )}
        />
      </label>
      <p>
        {t(
          "All teachers assigned to this cohort can spectate. Students may join at any time while the room is open.",
          "Все преподаватели этой группы смогут наблюдать за экзаменом. Студенты могут войти в любое время, пока комната открыта.",
        )}
      </p>
      {error && (
        <p role="alert" className="exam-error">
          {error}
        </p>
      )}
      <footer className="exam-actions">
        <button type="button" onClick={onClose}>
          {t("Cancel", "Отмена")}
        </button>
        <button className="exam-primary" type="submit" disabled={saving}>
          {t("Save exam", "Сохранить экзамен")}
        </button>
      </footer>
    </form>
  );
}
