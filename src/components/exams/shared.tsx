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
  const { t } = useExamCopy();
  return (
    <p className="exam-local-note">
      {t(
        "Local preview · schedules and logs stay in this browser. Camera previews are not broadcast.",
        "Локальный просмотр · расписание и журнал сохраняются в этом браузере. Изображение с камеры не передаётся.",
      )}
    </p>
  );
}
