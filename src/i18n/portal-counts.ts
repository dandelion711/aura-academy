import { locales, type Locale } from "./locales.ts";
type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
const en = {
  weeks: { one: "week", other: "weeks" },
  lessons: { one: "lesson", other: "lessons" },
  classes: { one: "class", other: "classes" },
  cohorts: { one: "cohort", other: "cohorts" },
  subjects: { one: "subject", other: "subjects" },
  students: { one: "student", other: "students" },
  teachers: { one: "teacher", other: "teachers" },
  accounts: { one: "account", other: "accounts" },
  records: { one: "lesson record", other: "lesson records" },
  notifications: { one: "notification", other: "notifications" },
  changes: { one: "change", other: "changes" },
} satisfies Record<string, Forms>;
export type CountNoun = keyof typeof en;
const ru: Record<CountNoun, Forms> = {
  weeks: { one: "неделя", few: "недели", many: "недель", other: "недели" },
  lessons: { one: "занятие", few: "занятия", many: "занятий", other: "занятия" },
  classes: { one: "группа", few: "группы", many: "групп", other: "группы" },
  cohorts: { one: "группа", few: "группы", many: "групп", other: "группы" },
  subjects: { one: "предмет", few: "предмета", many: "предметов", other: "предмета" },
  students: { one: "студент", few: "студента", many: "студентов", other: "студента" },
  teachers: {
    one: "преподаватель",
    few: "преподавателя",
    many: "преподавателей",
    other: "преподавателя",
  },
  accounts: { one: "счёт", few: "счёта", many: "счетов", other: "счёта" },
  records: {
    one: "запись занятия",
    few: "записи занятий",
    many: "записей занятий",
    other: "записи занятий",
  },
  notifications: {
    one: "уведомление",
    few: "уведомления",
    many: "уведомлений",
    other: "уведомления",
  },
  changes: { one: "изменение", few: "изменения", many: "изменений", other: "изменения" },
};
const zh: Record<CountNoun, Forms> = {
  weeks: { other: "周" },
  lessons: { other: "节课" },
  classes: { other: "个班级" },
  cohorts: { other: "个班级" },
  subjects: { other: "门科目" },
  students: { other: "位学员" },
  teachers: { other: "位教师" },
  accounts: { other: "个账户" },
  records: { other: "条课程记录" },
  notifications: { other: "条通知" },
  changes: { other: "项更改" },
};
export const countCatalogs: Record<Locale, Record<CountNoun, Forms>> = { en, ru, zh };
export function formatPortalCount(locale: Locale, noun: CountNoun, value: number) {
  const intl = locales[locale].intl;
  const forms = countCatalogs[locale][noun];
  const category = new Intl.PluralRules(intl).select(value);
  return `${new Intl.NumberFormat(intl).format(value)}${locale === "zh" ? "" : " "}${forms[category] ?? forms.other}`;
}
