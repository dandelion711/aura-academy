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
    en: "Contact support",
    ru: "Написать в поддержку",
    zh: "联系支持团队",
  },
  "Email address": {
    en: "Email address",
    ru: "Электронная почта",
    zh: "邮箱",
  },
  "Email not confirmed": {
    en: "Confirm your email before signing in.",
    ru: "Подтвердите почту перед входом.",
    zh: "请先验证邮箱后再登录。",
  },
  "Use the email and password from Aura Academy.": {
    en: "Use the email and password from Aura Academy.",
    ru: "Используйте почту и пароль от Aura Academy.",
    zh: "请使用 Aura Academy 提供的邮箱和密码。",
  },
  "Try the portal with sample data. Real records won’t change.": {
    en: "Try the portal with sample data. Real records won’t change.",
    ru: "Посмотрите портал на примерах — настоящие данные не изменятся.",
    zh: "使用示例数据体验学习中心，不会修改正式记录。",
  },
  "Hide password": {
    en: "Hide password",
    ru: "Скрыть пароль",
    zh: "隐藏密码",
  },
  "Invalid login credentials": {
    en: "Wrong email or password.",
    ru: "Неверная почта или пароль.",
    zh: "邮箱或密码错误。",
  },
  "Learning center": {
    en: "Learning center",
    ru: "Учебный портал",
    zh: "学习中心",
  },
  "Live login is not configured yet. Use the preview options below.": {
    en: "Sign-in is not set up yet. Use preview mode below.",
    ru: "Обычный вход ещё не настроен. Используйте демо-режим ниже.",
    zh: "登录尚未配置，请使用下方演示模式。",
  },
  "Live sign-in will be available after a Supabase project is connected.": {
    en: "Sign-in is not available yet. You can explore the preview portal.",
    ru: "Вход пока недоступен. Вы можете открыть демо-режим портала.",
    zh: "暂时无法登录，您可以先体验演示学习中心。",
  },
  "Manage your cohorts, students, attendance, and learning materials from one calm workspace.": {
    en: "Manage your cohorts, students, attendance, and learning materials in one place.",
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
    ru: "Демо-режим портала",
    zh: "体验学习中心",
  },
  "Preview portal options": {
    en: "Preview portal options",
    ru: "Роли для демо-режима портала",
    zh: "演示学习中心角色选项",
  },
  "Retry loading your account": {
    en: "Retry loading your account",
    ru: "Повторить загрузку аккаунта",
    zh: "重新加载账号",
  },
  "Secure access": {
    en: "Secure access",
    ru: "Безопасный вход",
    zh: "安全登录",
  },
  "Check your schedule, homework, and progress in one place.": {
    en: "Check your schedule, homework, and progress in one place.",
    ru: "Расписание, домашние задания и успехи — в одном месте.",
    zh: "在一个页面查看课表、作业和学习进度。",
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
    ru: "Входим…",
    zh: "正在登录…",
  },
  Student: {
    en: "Student",
    ru: "Студент",
    zh: "学员",
  },
  "Support teachers, organize cohorts, and keep student operations running smoothly.": {
    en: "Support teachers, organize cohorts, and keep student operations running smoothly.",
    ru: "Помогайте преподавателям, организуйте группы и учебные процессы.",
    zh: "协助教师、管理班级，让日常教学有序运转。",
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
    en: "Could not sign in. Check your connection and try again.",
    ru: "Не удалось войти. Проверьте подключение и попробуйте ещё раз.",
    zh: "无法登录，请检查网络后重试。",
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
    en: "Could not load your account. Try again.",
    ru: "Не удалось загрузить аккаунт. Попробуйте ещё раз.",
    zh: "无法加载您的账号，请重试。",
  },
  "Your classroom, thoughtfully organized": {
    en: "Your classroom, organized",
    ru: "Учебный процесс в одном месте",
    zh: "教学所需，尽在一处",
  },
  "Your learning, in one place": {
    en: "Your learning, in one place",
    ru: "Ваше обучение в одном месте",
    zh: "学习所需，尽在一处",
  },
  "Your sign-in could not be restored. Reconnect and try again.": {
    en: "Could not restore your session. Check your connection and try again.",
    ru: "Не удалось восстановить вход. Проверьте интернет и попробуйте снова.",
    zh: "登录状态恢复失败，请联网后重试。",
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
