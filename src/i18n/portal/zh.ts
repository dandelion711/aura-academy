import en from "./en.ts";
import { loginMessages } from "../login-messages.ts";

// Untranslated messages remain in English until their Chinese copy is reviewed.
const login = Object.fromEntries(
  Object.entries(loginMessages).map(([key, values]) => [key, values.zh]),
);
const zh = {
  ...en,
  ...login,
  Language: "语言",
  "Welcome to": "欢迎来到",
  "Learning center": "学习中心",
  "Certificate portal": "证书",
  "Verify a certificate": "验证证书",
  "Sign in": "登录",
  "App status": "应用状态",
  "You’re offline. Changes need a connection.": "当前处于离线状态。保存更改需要连接网络。",
  Weekly: "每周",
  "Every {value0} weeks": "每 {value0} 周",
  "Interval: {value0}": "间隔：{value0}",
  "No upcoming lessons": "暂无即将开始的课程",
  "Schedule not set": "尚未设置课表",
  "Next: {value0}": "下一节：{value0}",
  "Could not complete this action. Try again.": "无法完成此操作，请重试。",
} satisfies Record<keyof typeof en, string>;
export default zh;
