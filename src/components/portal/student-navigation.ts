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
  { id: "overview", label: "Overview", icon: TrendingUp },
  {
    id: "assignments",
    label: "Homework",
    icon: BookOpenCheck,
    widget: '[data-widget-open="homework"]',
  },
  {
    id: "attendance",
    label: "Attendance",
    icon: CheckCircle2,
    widget: '[data-widget-open="Attendance"]',
  },
  {
    id: "performance",
    label: "Performance",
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
  { id: "billing", label: "Billing", icon: WalletCards, widget: '[data-widget-open="Billing"]' },
];

export const studentPrimaryTabIds = [
  "overview",
  "assignments",
  "attendance",
  "performance",
  "billing",
] as const;
