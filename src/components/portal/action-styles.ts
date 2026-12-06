import { cn } from "@/lib/utils";

export const portalSecondaryAction =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-4 py-2 text-sm font-semibold text-slate-700 transition-[background-color,border-color,color,transform] duration-150 ease-out hover:bg-slate-50 hover:text-slate-900 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";
export const portalPrimaryAction =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-transparent bg-[#173c5a] px-4 py-2 text-sm font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-[#245577] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";
export const portalDestructiveAction = cn(
  portalSecondaryAction,
  "border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800",
);
export const portalLoginAction = cn(
  portalSecondaryAction,
  "h-auto max-w-full whitespace-normal border-sky-200 bg-sky-50 text-[#173c5a] hover:bg-sky-100 hover:text-[#173c5a]",
);
