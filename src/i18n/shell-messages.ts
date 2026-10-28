/** Titles and offline notices must work without loading the full portal catalogs. */
export const shellMessages = {
  Language: { en: "Language", ru: "Язык", zh: "语言" },
  "Welcome to": { en: "Welcome to", ru: "Добро пожаловать в", zh: "欢迎来到" },
  "Learning center": { en: "Learning center", ru: "Учебный портал", zh: "学习中心" },
  "Certificate portal": { en: "Certificates", ru: "Сертификаты", zh: "证书" },
  "Verify a certificate": {
    en: "Verify a certificate",
    ru: "Проверить сертификат",
    zh: "验证证书",
  },
  "Sign in": { en: "Sign in", ru: "Войти", zh: "登录" },
  "App status": { en: "App status", ru: "Состояние приложения", zh: "应用状态" },
  "You’re offline. Changes need a connection.": {
    en: "You’re offline. Changes need a connection.",
    ru: "Нет интернета. Для сохранения изменений нужно подключение.",
    zh: "当前处于离线状态。保存更改需要连接网络。",
  },
} as const;
