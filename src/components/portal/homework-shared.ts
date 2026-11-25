import { Check, CircleAlert, MinusCircle } from "lucide-react";
import type { HomeworkStatus } from "@/lib/portal-workflows";

export const statusMeta: Record<
  HomeworkStatus,
  { label: string; shortLabel: string; style: string; icon: typeof Check }
> = {
  completed: {
    label: "Completed",
    shortLabel: "Done",
    style: "bg-emerald-100 text-emerald-700",
    icon: Check,
  },
  incomplete: {
    label: "Not completed",
    shortLabel: "Not done",
    style: "bg-red-100 text-red-700",
    icon: CircleAlert,
  },
  poor: {
    label: "Needs work",
    shortLabel: "Needs work",
    style: "bg-amber-100 text-amber-700",
    icon: CircleAlert,
  },
  not_assigned: {
    label: "No homework assigned",
    shortLabel: "None set",
    style: "bg-slate-200 text-slate-600",
    icon: MinusCircle,
  },
};

export function formatLessonDate(intlLocale: string, value: string) {
  return new Intl.DateTimeFormat(intlLocale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
