import {
  TrendingUp,
  BookOpenCheck,
  CheckCircle2,
  Award,
  Megaphone,
  Bell,
  WalletCards,
} from "lucide-react";
import type { PortalNavItem } from "./PortalShell";

export const studentNav: PortalNavItem[] = [
  { id: "overview", label: "Overview", tabLabel: "Tab: Overview", icon: TrendingUp },
  {
    id: "assignments",
    label: "Homework",
    tabLabel: "Tab: Homework",
    icon: BookOpenCheck,
    widget: '[data-widget-open="homework"]',
  },
  {
    id: "attendance",
    label: "Attendance",
    tabLabel: "Tab: Attendance",
    icon: CheckCircle2,
    widget: '[data-widget-open="Attendance"]',
  },
  {
    id: "performance",
    label: "Performance",
    tabLabel: "Tab: Performance",
    icon: Award,
    widget: '[data-widget-open^="performance:"]',
  },
  {
    id: "announcements",
    label: "Announcements",
    icon: Megaphone,
    widget: '[data-widget-open="Announcements"]',
  },
  { id: "notifications", label: "Notifications", icon: Bell },
  {
    id: "billing",
    label: "Billing",
    tabLabel: "Tab: Billing",
    icon: WalletCards,
    widget: '[data-widget-open="Billing"]',
  },
];

export const studentPrimaryTabIds = [
  "overview",
  "assignments",
  "attendance",
  "performance",
  "billing",
] as const;

export const teacherPrimaryTabIds = [
  "overview",
  "classes",
  "attendance",
  "assignments",
  "performance",
] as const;

export const adminPrimaryTabIds = [
  "overview",
  "analytics",
  "cohorts",
  "students",
  "payments",
] as const;
