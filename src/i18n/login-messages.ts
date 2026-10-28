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
    zh: "返回 Aura Academy",
  },
  "Contact student support": {
    en: "Contact student support",
    ru: "Связаться с поддержкой студентов",
    zh: "联系学生支持",
  },
  "Email address": {
    en: "Email address",
    ru: "Электронная почта",
    zh: "电子邮箱",
  },
  "Email not confirmed": {
    en: "Email not confirmed",
    ru: "Электронная почта не подтверждена",
    zh: "邮箱尚未验证",
  },
  "Enter the account details provided by Aura Academy.": {
    en: "Enter the account details provided by Aura Academy.",
    ru: "Введите данные учётной записи, предоставленные Aura Academy.",
    zh: "请输入 Aura Academy 提供的账号信息。",
  },
  "Everything in one place": {
    en: "Everything in one place",
    ru: "Всё в одном месте",
    zh: "一切尽在一处",
  },
  "Explore sample data without changing the live academy records.": {
    en: "Explore sample data without changing the live academy records.",
    ru: "Изучите примеры данных, не меняя записи академии.",
    zh: "浏览示例数据，不会更改学院的实际记录。",
  },
  "Hide password": {
    en: "Hide password",
    ru: "Скрыть пароль",
    zh: "隐藏密码",
  },
  "Invalid login credentials": {
    en: "Invalid login credentials",
    ru: "Неверная почта или пароль",
    zh: "邮箱或密码不正确",
  },
  "Learning center": {
    en: "Learning center",
    ru: "Учебный портал",
    zh: "学习中心",
  },
  "Live login is not configured yet. Use the preview options below.": {
    en: "Live login is not configured yet. Use the preview options below.",
    ru: "Вход ещё не настроен. Используйте демонстрационный режим ниже.",
    zh: "登录尚未配置，请使用下方的预览选项。",
  },
  "Live sign-in will be available after a Supabase project is connected.": {
    en: "Sign-in is not available yet. You can explore the preview portal.",
    ru: "Вход пока недоступен. Вы можете посмотреть демонстрационный портал.",
    zh: "登录暂不可用，您可以浏览预览门户。",
  },
  "Manage your classes, students, attendance, and learning materials from one calm workspace.": {
    en: "Manage your classes, students, attendance, and learning materials from one calm workspace.",
    ru: "Управляйте группами, студентами, посещаемостью и учебными материалами в одном месте.",
    zh: "在一个地方管理班级、学生、出勤和学习资料。",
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
    zh: "预览门户",
  },
  "Retry loading your account": {
    en: "Retry loading your account",
    ru: "Повторить загрузку аккаунта",
    zh: "重新加载账号",
  },
  "Secure access": {
    en: "Secure access",
    ru: "Защищённый доступ",
    zh: "安全访问",
  },
  "See what is happening today, stay on top of your progress, and keep every part of your course close at hand.":
    {
      en: "See what is happening today, stay on top of your progress, and keep every part of your course close at hand.",
      ru: "Узнавайте, что происходит сегодня, следите за прогрессом и держите всё необходимое для курса под рукой.",
      zh: "查看今天的安排，了解学习进度，并随时查阅课程内容。",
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
    zh: "学生",
  },
  "Support teachers, organize classes, and keep student operations running smoothly.": {
    en: "Support teachers, organize classes, and keep student operations running smoothly.",
    ru: "Поддерживайте преподавателей, организуйте группы и учебные процессы.",
    zh: "支持教师、组织班级，让学生管理工作顺利进行。",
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
    zh: "学校情况一目了然",
  },
  "Unable to sign in.": {
    en: "Unable to sign in.",
    ru: "Не удалось войти.",
    zh: "无法登录。",
  },
  "Welcome back to Aura.": {
    en: "Welcome back to Aura.",
    ru: "С возвращением в Aura.",
    zh: "欢迎回到 Aura。",
  },
  "Welcome back, admin.": {
    en: "Welcome back, admin.",
    ru: "С возвращением, администратор.",
    zh: "欢迎回来，管理员。",
  },
  "Welcome back, teacher.": {
    en: "Welcome back, teacher.",
    ru: "С возвращением, преподаватель.",
    zh: "欢迎回来，教师。",
  },
  "Your account is inactive. Contact an administrator for access.": {
    en: "Your account is inactive. Contact an administrator for access.",
    ru: "Ваш аккаунт неактивен. Обратитесь к администратору.",
    zh: "您的账号已停用，请联系管理员获取访问权限。",
  },
  "Your account profile could not be loaded.": {
    en: "Your account profile could not be loaded.",
    ru: "Не удалось загрузить профиль аккаунта.",
    zh: "无法加载账号资料。",
  },
  "Your classroom, thoughtfully organized": {
    en: "Your classroom, thoughtfully organized",
    ru: "Ваш учебный класс в одном месте",
    zh: "您的课堂，井然有序",
  },
  "Your learning, in one place": {
    en: "Your learning, in one place",
    ru: "Ваше обучение в одном месте",
    zh: "学习内容，尽在一处",
  },
  "Your sign-in could not be restored. Reconnect and try again.": {
    en: "Your sign-in could not be restored. Reconnect and try again.",
    ru: "Не удалось восстановить вход. Подключитесь к интернету и повторите попытку.",
    zh: "无法恢复登录，请重新连接网络后重试。",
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
