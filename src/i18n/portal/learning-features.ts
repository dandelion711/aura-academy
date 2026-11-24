export const learningFeatureRussian = {
  "Final score: {value0} / 100": "Итоговая оценка: {value0} / 100",
  "View attendance": "Открыть посещаемость",
  "Attendance scores are disabled for your current cohorts.":
    "Оценки за посещаемость отключены для ваших текущих групп.",
  "Scores and exams": "Оценки и экзамены",
  "Classwork scores": "Оценки за работу на занятиях",
  "Homework scores": "Оценки за домашние задания",
  "Attendance scores": "Оценки за посещаемость",
  Exams: "Экзамены",
  Enabled: "Включено",
  Disabled: "Отключено",
  "Choose which scores and exams this cohort uses. Only enabled scores contribute to overall performance. These choices are fixed when the cohort is created.":
    "Выберите оценки и экзамены для этой группы. В общую успеваемость входят только включённые оценки. После создания группы эти настройки изменить нельзя.",
  "Attendance tracking and homework activities remain available when their scores are disabled.":
    "Учёт посещаемости и работа с домашними заданиями доступны даже при отключённых оценках.",
  "Choose valid cohort scoring options": "Выберите допустимые настройки оценок группы",
  "Cohort scoring options are fixed at creation": "Настройки оценок группы задаются при создании",
  "Classwork scores are disabled for this cohort.":
    "Оценки за работу на занятиях отключены для этой группы.",
  "Follow the scores and assessments enabled for each cohort.":
    "Следите за оценками и результатами по каждой группе.",
  "Enabled scores have equal weight within this class.":
    "Включённые оценки имеют одинаковый вес в этой группе.",
  "Performance scores are disabled for this cohort.":
    "Оценки успеваемости отключены для этой группы.",
  "Overall performance appears when every enabled score is available.":
    "Общая успеваемость появится, когда будут доступны все включённые оценки.",
  "Scores and exams are disabled for this cohort. Certificates can be issued without grades.":
    "Оценки и экзамены отключены для этой группы. Сертификаты можно выдавать без оценок.",
  "Awaiting enabled scores": "Ожидаются включённые оценки",
  Ungraded: "Без оценки",
  "Save all enabled scores before issuing.": "Перед выдачей сохраните все включённые оценки.",
  "Complete all enabled scores in Assessments first. Original record links are optional.":
    "Сначала заполните все включённые оценки в разделе результатов. Ссылки на исходные работы необязательны.",
  "{value0} of {value1} components graded": "Оценено компонентов: {value0} из {value1}",
  "Exams are disabled for this cohort": "Экзамены отключены для этой группы",
  "Classwork scores are disabled for this cohort":
    "Оценки за работу на занятиях отключены для этой группы",
  "Performance scores are disabled for this cohort":
    "Оценки успеваемости отключены для этой группы",
};
const learningFeatureEnglishOverrides: Record<string, string> = {
  "Attendance scores are disabled for your current cohorts.":
    "Attendance scores are disabled for your current classes.",
  "Follow the scores and assessments enabled for each cohort.":
    "Follow scores and assessments for each class.",
  "Performance scores are disabled for this cohort.":
    "Performance scores are disabled for this class.",
};
export const learningFeatureEnglish = Object.fromEntries(
  Object.keys(learningFeatureRussian).map((key) => [
    key,
    learningFeatureEnglishOverrides[key] ?? key,
  ]),
) as { [Key in keyof typeof learningFeatureRussian]: string };
