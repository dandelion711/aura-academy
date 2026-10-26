import type { Locale } from "./locales.ts";

/** Login copy stays independent of the full portal catalogs. Values are checked for parity. */
export const loginMessages = {
  Admin: {
    en: "Admin",
    ru: "Администратор",
  },
  Administrator: {
    en: "Administrator",
    ru: "Администратор",
  },
  "Aura Academy": {
    en: "Aura Academy",
    ru: "Aura Academy",
  },
  "Back to Aura Academy": {
    en: "Back to Aura Academy",
    ru: "Вернуться в Aura Academy",
  },
  "Contact student support": {
    en: "Contact student support",
    ru: "Связаться с поддержкой студентов",
  },
  "Email address": {
    en: "Email address",
    ru: "Электронная почта",
  },
  "Email not confirmed": {
    en: "Email not confirmed",
    ru: "Электронная почта не подтверждена",
  },
  "Enter the account details provided by Aura Academy.": {
    en: "Enter the account details provided by Aura Academy.",
    ru: "Введите данные учётной записи, предоставленные Aura Academy.",
  },
  "Everything in one place": {
    en: "Everything in one place",
    ru: "Всё в одном месте",
  },
  "Explore sample data without changing the live academy records.": {
    en: "Explore sample data without changing the live academy records.",
    ru: "Изучите примеры данных, не меняя записи академии.",
  },
  "Hide password": {
    en: "Hide password",
    ru: "Скрыть пароль",
  },
  "Invalid login credentials": {
    en: "Invalid login credentials",
    ru: "Неверная почта или пароль",
  },
  "Learning center": {
    en: "Learning center",
    ru: "Учебный портал",
  },
  "Live login is not configured yet. Use the preview options below.": {
    en: "Live login is not configured yet. Use the preview options below.",
    ru: "Вход ещё не настроен. Используйте демонстрационный режим ниже.",
  },
  "Live sign-in will be available after a Supabase project is connected.": {
    en: "Sign-in is not available yet. You can explore the preview portal.",
    ru: "Вход пока недоступен. Вы можете посмотреть демонстрационный портал.",
  },
  "Manage your classes, students, attendance, and learning materials from one calm workspace.": {
    en: "Manage your classes, students, attendance, and learning materials from one calm workspace.",
    ru: "Управляйте группами, студентами, посещаемостью и учебными материалами в одном месте.",
  },
  "Need help?": {
    en: "Need help?",
    ru: "Нужна помощь?",
  },
  Password: {
    en: "Password",
    ru: "Пароль",
  },
  "Preview portal": {
    en: "Preview portal",
    ru: "Просмотр портала",
  },
  "Retry loading your account": {
    en: "Retry loading your account",
    ru: "Повторить загрузку аккаунта",
  },
  "Secure access": {
    en: "Secure access",
    ru: "Защищённый доступ",
  },
  "See what is happening today, stay on top of your progress, and keep every part of your course close at hand.":
    {
      en: "See what is happening today, stay on top of your progress, and keep every part of your course close at hand.",
      ru: "Узнавайте, что происходит сегодня, следите за прогрессом и держите всё необходимое для курса под рукой.",
    },
  "Show password": {
    en: "Show password",
    ru: "Показать пароль",
  },
  "Sign in": {
    en: "Sign in",
    ru: "Войти",
  },
  "Signing in…": {
    en: "Signing in…",
    ru: "Вход…",
  },
  Student: {
    en: "Student",
    ru: "Студент",
  },
  "Support teachers, organize classes, and keep student operations running smoothly.": {
    en: "Support teachers, organize classes, and keep student operations running smoothly.",
    ru: "Поддерживайте преподавателей, организуйте группы и учебные процессы.",
  },
  Teacher: {
    en: "Teacher",
    ru: "Преподаватель",
  },
  "Technical details": {
    en: "Technical details",
    ru: "Технические подробности",
  },
  "The whole school, clearly in view": {
    en: "The whole school, clearly in view",
    ru: "Вся школа как на ладони",
  },
  "Unable to sign in.": {
    en: "Unable to sign in.",
    ru: "Не удалось войти.",
  },
  "Welcome back to Aura.": {
    en: "Welcome back to Aura.",
    ru: "С возвращением в Aura.",
  },
  "Welcome back, admin.": {
    en: "Welcome back, admin.",
    ru: "С возвращением, администратор.",
  },
  "Welcome back, teacher.": {
    en: "Welcome back, teacher.",
    ru: "С возвращением, преподаватель.",
  },
  "Your account is inactive. Contact an administrator for access.": {
    en: "Your account is inactive. Contact an administrator for access.",
    ru: "Ваш аккаунт неактивен. Обратитесь к администратору.",
  },
  "Your account profile could not be loaded.": {
    en: "Your account profile could not be loaded.",
    ru: "Не удалось загрузить профиль аккаунта.",
  },
  "Your classroom, thoughtfully organized": {
    en: "Your classroom, thoughtfully organized",
    ru: "Ваш учебный класс в одном месте",
  },
  "Your learning, in one place": {
    en: "Your learning, in one place",
    ru: "Ваше обучение в одном месте",
  },
  "Your sign-in could not be restored. Reconnect and try again.": {
    en: "Your sign-in could not be restored. Reconnect and try again.",
    ru: "Не удалось восстановить вход. Подключитесь к интернету и повторите попытку.",
  },
  options: {
    en: "options",
    ru: "вариантов",
  },
} as const;

export function translateLogin(locale: Locale, message: string) {
  return Object.hasOwn(loginMessages, message)
    ? loginMessages[message as keyof typeof loginMessages][locale]
    : message;
}

/** Keep sign-in failures and their diagnostics available even when offline. */
export function loginErrorPresentation(locale: Locale, error: string) {
  if (Object.hasOwn(loginMessages, error)) return { message: translateLogin(locale, error) };
  if (Object.values(loginMessages).some((message) => message[locale] === error))
    return { message: error };
  const unwrapped = error
    .replace(
      /^(?:Courses|Student portal|Staff portal|Session|Attendance|Homework|Certificates): /,
      "",
    )
    .replace(/ \((?:HTTP \d{3}|[A-Z0-9_]+)\)$/, "");
  if (Object.hasOwn(loginMessages, unwrapped))
    return { message: translateLogin(locale, unwrapped), details: error };
  return { message: translateLogin(locale, "Unable to sign in."), details: error };
}
