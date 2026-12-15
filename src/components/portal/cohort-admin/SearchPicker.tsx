import { useId, useMemo, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GlassButton, GlassSearchField } from "@/components/ui/portal-glass";
import { matchesSearch, pageWindow } from "@/lib/course-platform/admin-directory";
import { action, control } from "./styles";
import { useStudentGlass } from "../StudentPortalShared";

/** Bounded, searchable choices. Selection persists when a query or page changes. */
export function SearchPicker({
  label,
  choices,
  value,
  multiple = false,
  optional = false,
  emptyLabel,
  onChange,
}: {
  label: string;
  choices: { id: string; name: string }[];
  value: string | string[];
  multiple?: boolean;
  optional?: boolean;
  emptyLabel?: string;
  onChange: (value: string | string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const id = useId();
  const glass = useStudentGlass();
  const selected = new Set(Array.isArray(value) ? value : value ? [value] : []);
  const names = useMemo(() => new Map(choices.map((c) => [c.id, c.name])), [choices]);
  const filtered = useMemo(
    () => choices.filter((c) => matchesSearch(query, [c.name, c.id])),
    [choices, query],
  );
  const window = pageWindow(filtered.length, page, 20);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
          setPage(1);
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={
            glass
              ? "aura-glass aura-glass-field-trigger mt-1 w-full text-sm font-normal"
              : `${action} mt-1 w-full justify-between text-left font-normal`
          }
        >
          <span className="min-w-0 break-words">
            {multiple
              ? selected.size
                ? `${selected.size} selected`
                : "Choose…"
              : selected.size
                ? (names.get(String(value)) ?? String(value))
                : (emptyLabel ?? (optional ? "None / inherit" : "Choose…"))}
          </span>
          <ChevronDown className="shrink-0" size={16} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={
          glass
            ? "aura-glass aura-glass-popover w-[var(--radix-popover-trigger-width)] min-w-64 max-w-[calc(100vw-2rem)] p-3"
            : "w-[var(--radix-popover-trigger-width)] min-w-64 max-w-[calc(100vw-2rem)] p-3"
        }
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          document.getElementById(id)?.focus();
        }}
      >
        <label
          htmlFor={id}
          className={`text-xs font-medium ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
        >
          Search {label.toLowerCase()}
        </label>
        {glass ? (
          <GlassSearchField
            id={id}
            size="lg"
            clearable
            className="mt-1 w-full"
            value={query}
            onValueChange={(nextQuery) => {
              setQuery(nextQuery);
              setPage(1);
            }}
          />
        ) : (
          <div className="relative mt-1">
            <Search className="absolute left-3 top-3.5 text-slate-500" size={16} />
            <input
              id={id}
              type="search"
              className={`${control} w-full pl-9`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
        <div
          className={`my-2 flex items-center justify-between text-xs ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
        >
          <span role="status">{filtered.length.toLocaleString()} matches</span>
          {(optional || multiple) && selected.size > 0 && (
            <button
              type="button"
              className={`flex min-h-11 items-center gap-1 rounded-lg px-2 ${glass ? "text-[var(--lg-fill)]" : "text-sky-800"}`}
              onClick={() => {
                onChange(multiple ? [] : "");
                if (!multiple) setOpen(false);
              }}
            >
              <X size={12} /> Clear selection
            </button>
          )}
        </div>
        <div className="max-h-64 overflow-auto" role="group" aria-label={`${label} choices`}>
          {filtered.slice(window.start, window.end).map((choice) =>
            multiple ? (
              <label
                key={choice.id}
                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg p-2 ${glass ? "hover:bg-[var(--lg-within)]" : "hover:bg-slate-50"}`}
              >
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0 accent-sky-800"
                  checked={selected.has(choice.id)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? [...selected, choice.id]
                        : [...selected].filter((id) => id !== choice.id),
                    )
                  }
                />
                <span className="break-words text-sm">{choice.name}</span>
              </label>
            ) : (
              <button
                key={choice.id}
                type="button"
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg p-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-sky-600 ${glass ? "hover:bg-[var(--lg-within)]" : "hover:bg-sky-50"}`}
                aria-pressed={selected.has(choice.id)}
                onClick={() => {
                  onChange(choice.id);
                  setOpen(false);
                }}
              >
                <span className="break-words">{choice.name}</span>
                {selected.has(choice.id) && <Check className="shrink-0" size={16} />}
              </button>
            ),
          )}
          {!filtered.length && (
            <p
              className={`py-5 text-center text-sm ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
            >
              No matches. Try another name or ID.
            </p>
          )}
        </div>
        <div
          className={`mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs ${glass ? "border-[var(--lg-separator)] text-[var(--lg-muted)]" : "border-slate-200 text-slate-600"}`}
        >
          {glass ? (
            <GlassButton
              type="button"
              size="sm"
              className="min-h-11"
              disabled={window.page === 1}
              onClick={() => setPage(window.page - 1)}
            >
              Previous
            </GlassButton>
          ) : (
            <button
              type="button"
              className={action}
              disabled={window.page === 1}
              onClick={() => setPage(window.page - 1)}
            >
              Previous
            </button>
          )}
          <span>
            {window.page} / {window.pages}
          </span>
          {glass ? (
            <GlassButton
              type="button"
              size="sm"
              className="min-h-11"
              disabled={window.page === window.pages}
              onClick={() => setPage(window.page + 1)}
            >
              Next
            </GlassButton>
          ) : (
            <button
              type="button"
              className={action}
              disabled={window.page === window.pages}
              onClick={() => setPage(window.page + 1)}
            >
              Next
            </button>
          )}
        </div>
        {multiple &&
          (glass ? (
            <GlassButton
              type="button"
              variant="filled"
              className="mt-2 min-h-11 w-full justify-center"
              onClick={() => setOpen(false)}
            >
              Done · {selected.size} selected
            </GlassButton>
          ) : (
            <button
              type="button"
              className={`${action} mt-2 w-full`}
              onClick={() => setOpen(false)}
            >
              Done · {selected.size} selected
            </button>
          ))}
      </PopoverContent>
    </Popover>
  );
}
