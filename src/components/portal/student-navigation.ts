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
  { id: "assignments", label: "Homework", icon: BookOpenCheck },
  { id: "attendance", label: "Attendance", icon: CheckCircle2 },
  { id: "performance", label: "Performance", icon: Award },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "billing", label: "Billing", icon: WalletCards },
];
