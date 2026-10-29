import type { Locale } from "./locales.ts";

/** Login copy stays independent of the full portal catalogs. Values are checked for parity. */
export const loginMessages = {
  Admin: {
    en: "Admin",
    ru: "Администратор",
    zh: "管理员",
  },
  Administrator: {
    en: "Administrator",
    ru: "Администратор",
    zh: "管理员",
  },
  "Aura Academy": {
    en: "Aura Academy",
    ru: "Aura Academy",
    zh: "Aura Academy",
  },
  "Back to Aura Academy": {
    en: "Back to Aura Academy",
    ru: "Вернуться в Aura Academy",
    zh: "返回Aura Academy",
  },
  "Contact student support": {
    en: "Contact student support",
    ru: "Связаться с поддержкой студентов",
    zh: "联系学员支持",
  },
  "Email address": {
    en: "Email address",
    ru: "Электронная почта",
    zh: "邮箱",
  },
  "Email not confirmed": {
    en: "Email not confirmed",
    ru: "Электронная почта не подтверждена",
    zh: "邮箱尚未验证",
  },
  "Enter the account details provided by Aura Academy.": {
    en: "Enter the account details provided by Aura Academy.",
    ru: "Введите данные учётной записи, предоставленные Aura Academy.",
    zh: "请输入Aura Academy提供的账号信息。",
  },
  "Everything in one place": {
    en: "Everything in one place",
    ru: "Всё в одном месте",
    zh: "学习所需，尽在一处",
  },
  "Explore sample data without changing the live academy records.": {
    en: "Explore sample data without changing the live academy records.",
    ru: "Изучите примеры данных, не меняя записи академии.",
    zh: "体验示例数据，不会修改学院的正式记录。",
  },
  "Hide password": {
    en: "Hide password",
    ru: "Скрыть пароль",
    zh: "隐藏密码",
  },
  "Invalid login credentials": {
    en: "Invalid login credentials",
    ru: "Неверная почта или пароль",
    zh: "邮箱或密码错误",
  },
  "Learning center": {
    en: "Learning center",
    ru: "Учебный портал",
    zh: "学习中心",
  },
  "Live login is not configured yet. Use the preview options below.": {
    en: "Live login is not configured yet. Use the preview options below.",
    ru: "Вход ещё не настроен. Используйте демонстрационный режим ниже.",
    zh: "登录尚未配置，请使用下方演示模式。",
  },
  "Live sign-in will be available after a Supabase project is connected.": {
    en: "Sign-in is not available yet. You can explore the preview portal.",
    ru: "Вход пока недоступен. Вы можете посмотреть демонстрационный портал.",
    zh: "暂时无法登录，您可以先体验演示学习中心。",
  },
  "Manage your classes, students, attendance, and learning materials from one calm workspace.": {
    en: "Manage your classes, students, attendance, and learning materials from one calm workspace.",
    ru: "Управляйте группами, студентами, посещаемостью и учебными материалами в одном месте.",
    zh: "在同一工作区管理班级、学员、出勤和学习材料。",
  },
  "Need help?": {
    en: "Need help?",
    ru: "Нужна помощь?",
    zh: "需要帮助？",
  },
  Password: {
    en: "Password",
    ru: "Пароль",
    zh: "密码",
  },
  "Preview portal": {
    en: "Preview portal",
    ru: "Просмотр портала",
    zh: "体验学习中心",
  },
  "Retry loading your account": {
    en: "Retry loading your account",
    ru: "Повторить загрузку аккаунта",
    zh: "重新加载账号",
  },
  "Secure access": {
    en: "Secure access",
    ru: "Защищённый доступ",
    zh: "安全登录",
  },
  "See what is happening today, stay on top of your progress, and keep every part of your course close at hand.":
    {
      en: "See what is happening today, stay on top of your progress, and keep every part of your course close at hand.",
      ru: "Узнавайте, что происходит сегодня, следите за прогрессом и держите всё необходимое для курса под рукой.",
      zh: "查看今日安排，了解学习进度，随时找到课程所需。",
    },
  "Show password": {
    en: "Show password",
    ru: "Показать пароль",
    zh: "显示密码",
  },
  "Sign in": {
    en: "Sign in",
    ru: "Войти",
    zh: "登录",
  },
  "Signing in…": {
    en: "Signing in…",
    ru: "Вход…",
    zh: "正在登录…",
  },
  Student: {
    en: "Student",
    ru: "Студент",
    zh: "学员",
  },
  "Support teachers, organize classes, and keep student operations running smoothly.": {
    en: "Support teachers, organize classes, and keep student operations running smoothly.",
    ru: "Поддерживайте преподавателей, организуйте группы и учебные процессы.",
    zh: "支持教师工作、安排班级，让教学日常有序进行。",
  },
  Teacher: {
    en: "Teacher",
    ru: "Преподаватель",
    zh: "教师",
  },
  "Technical details": {
    en: "Technical details",
    ru: "Технические подробности",
    zh: "技术详情",
  },
  "The whole school, clearly in view": {
    en: "The whole school, clearly in view",
    ru: "Вся школа как на ладони",
    zh: "全校事务，一目了然",
  },
  "Unable to sign in.": {
    en: "Unable to sign in.",
    ru: "Не удалось войти.",
    zh: "登录失败。",
  },
  "Welcome back to Aura.": {
    en: "Welcome back to Aura.",
    ru: "С возвращением в Aura.",
    zh: "欢迎回到Aura。",
  },
  "Welcome back, admin.": {
    en: "Welcome back, admin.",
    ru: "С возвращением, администратор.",
    zh: "管理员，欢迎回来。",
  },
  "Welcome back, teacher.": {
    en: "Welcome back, teacher.",
    ru: "С возвращением, преподаватель.",
    zh: "老师，欢迎回来。",
  },
  "Your account is inactive. Contact an administrator for access.": {
    en: "Your account is inactive. Contact an administrator for access.",
    ru: "Ваш аккаунт неактивен. Обратитесь к администратору.",
    zh: "您的账号已停用，请联系管理员。",
  },
  "Your account profile could not be loaded.": {
    en: "Your account profile could not be loaded.",
    ru: "Не удалось загрузить профиль аккаунта.",
    zh: "账号资料加载失败。",
  },
  "Your classroom, thoughtfully organized": {
    en: "Your classroom, thoughtfully organized",
    ru: "Ваш учебный класс в одном месте",
    zh: "教学所需，尽在一处",
  },
  "Your learning, in one place": {
    en: "Your learning, in one place",
    ru: "Ваше обучение в одном месте",
    zh: "学习所需，尽在一处",
  },
  "Your sign-in could not be restored. Reconnect and try again.": {
    en: "Your sign-in could not be restored. Reconnect and try again.",
    ru: "Не удалось восстановить вход. Подключитесь к интернету и повторите попытку.",
    zh: "登录状态恢复失败，请联网后重试。",
  },
  options: {
    en: "options",
    ru: "вариантов",
    zh: "个选项",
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
