import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { Exam } from "@/lib/exams/local-store";
export function useExamCopy() {
  const { intlLocale } = usePortalI18n();
  const ru = intlLocale.startsWith("ru");
  return { t: (en: string, russian: string) => (ru ? russian : en), locale: intlLocale };
}
export function ExamStatus({ exam }: { exam: Exam }) {
  const { t } = useExamCopy();
  return (
    <span className={`exam-status exam-status-${exam.status}`}>
      {
        {
          scheduled: t("Scheduled", "Запланирован"),
          open: t("Room open", "Комната открыта"),
          ended: t("Ended", "Завершён"),
          cancelled: t("Cancelled", "Отменён"),
        }[exam.status]
      }
    </span>
  );
}
export function LocalNotice() {
  const { demoMode } = useAuth();
  const { t } = useExamCopy();
  return (
    <p className="exam-local-note">
      {demoMode
        ? t(
            "Local preview · schedules and logs stay in this browser. Camera previews are not broadcast.",
            "Локальный просмотр · расписание и журнал сохраняются в этом браузере. Изображение с камеры не передаётся.",
          )
        : t(
            "Live exam · microphone and recording are off. Session history is available to staff for 30 days.",
            "Экзамен · микрофон и запись выключены. История доступна сотрудникам 30 дней.",
          )}
    </p>
  );
}
