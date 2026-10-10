import { cn } from "@/lib/utils";

export const control =
  "min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 disabled:opacity-40";
export const action = `${control} inline-flex items-center justify-center gap-2 font-medium hover:bg-slate-50`;
export const primaryAction = cn(
  action,
  "border-transparent bg-[#173c5a] text-white hover:bg-[#245577]",
);
