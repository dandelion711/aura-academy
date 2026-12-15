import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { action, control } from "./styles";
import { SearchPicker } from "./SearchPicker";
import { matchesSearch, pageWindow } from "@/lib/course-platform/admin-directory";
import { GlassButton, GlassSearchField } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { useStudentGlass } from "../StudentPortalShared";

export type Column<T> = {
  id: string;
  label: string;
  value?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  className?: string;
};
export type Filter<T> = {
  id: string;
  label: string;
  allLabel?: string;
  options: { value: string; label: string }[];
  matches: (row: T, value: string) => boolean;
};

export function DataTable<T>({
  title,
  description,
  rows,
  columns,
  rowKey,
  search,
  searchLabel,
  filters = [],
  initialSort,
  initialDirection = "asc",
  empty = "No records yet.",
  toolbar,
  onRowOpen,
  rowLabel,
  initialFilters = {},
  mobileCards = false,
}: {
  title: string;
  description?: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  search: (row: T) => unknown[];
  searchLabel: string;
  filters?: Filter<T>[];
  initialSort?: string;
  initialDirection?: "asc" | "desc";
  empty?: string;
  toolbar?: ReactNode;
  onRowOpen?: (row: T) => void;
  rowLabel?: (row: T) => string;
  initialFilters?: Record<string, string>;
  mobileCards?: boolean;
}) {
  const glass = useStudentGlass();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selected, setSelected] = useState<Record<string, string>>(initialFilters);
  const [sort, setSort] = useState({
    id: initialSort ?? columns[0]?.id,
    direction: initialDirection,
  });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const filtered = useMemo(() => {
    const result = rows.filter(
      (row) =>
        matchesSearch(deferredQuery, search(row)) &&
        filters.every((f) => !selected[f.id] || f.matches(row, selected[f.id])),
    );
    const column = columns.find((c) => c.id === sort.id);
    if (column?.value)
      result.sort((a, b) => {
        const av = column.value!(a),
          bv = column.value!(b);
        const comparison =
          typeof av === "number" && typeof bv === "number"
            ? av - bv
            : String(av).localeCompare(String(bv), undefined, {
                numeric: true,
                sensitivity: "base",
              });
        return (
          (sort.direction === "asc" ? comparison : -comparison) ||
          rowKey(a).localeCompare(rowKey(b))
        );
      });
    return result;
  }, [rows, deferredQuery, search, filters, selected, columns, sort, rowKey]);
  const window = pageWindow(filtered.length, page, size);
  const hasFilters = !!query || Object.values(selected).some(Boolean);
  return (
    <section
      aria-label={title}
      className={
        glass
          ? "portal-card min-w-0 overflow-hidden rounded-[22px]"
          : "min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-5 sm:px-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {title}{" "}
            <span className="ml-2 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">
              {rows.length.toLocaleString()}
            </span>
          </h2>
          {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
        </div>
        {toolbar}
      </div>
      <div className="flex flex-wrap items-end gap-3 px-4 py-4 sm:px-5">
        <label className="min-w-0 flex-[1_1_16rem] text-xs font-medium text-slate-600">
          {searchLabel}
          {glass ? (
            <div className="mt-1">
              <GlassSearchField
                size="md"
                value={query}
                onValueChange={(next) => {
                  setQuery(next);
                  setPage(1);
                }}
                placeholder={searchLabel}
                aria-label={searchLabel}
                enterKeyHint="search"
                clearable
                className="w-full"
              />
            </div>
          ) : (
            <span className="relative mt-1 block">
              <Search
                aria-hidden="true"
                size={16}
                className="pointer-events-none absolute left-3 top-3.5 text-slate-500"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                className={`${control} w-full pl-9`}
                placeholder={searchLabel}
              />
            </span>
          )}
        </label>
        {filters.map((filter) => (
          <div
            key={filter.id}
            className="min-w-0 flex-[1_1_10rem] text-xs font-medium text-slate-600 sm:max-w-52"
          >
            <span>{filter.label}</span>
            {filter.options.length > 20 ? (
              <SearchPicker
                label={filter.label}
                choices={filter.options.map((option) => ({ id: option.value, name: option.label }))}
                value={selected[filter.id] ?? ""}
                optional
                emptyLabel={filter.allLabel ?? `All ${filter.label.toLowerCase()}`}
                onChange={(value) => {
                  setSelected({ ...selected, [filter.id]: String(value) });
                  setPage(1);
                }}
              />
            ) : glass ? (
              <GlassClassSelect
                label={filter.label}
                className="mt-1 w-full"
                value={selected[filter.id] ?? ""}
                onValueChange={(value) => {
                  setSelected({ ...selected, [filter.id]: value });
                  setPage(1);
                }}
                options={[
                  { value: "", label: filter.allLabel ?? `All ${filter.label.toLowerCase()}` },
                  ...filter.options,
                ]}
              />
            ) : (
              <select
                aria-label={filter.label}
                value={selected[filter.id] ?? ""}
                onChange={(e) => {
                  setSelected({ ...selected, [filter.id]: e.target.value });
                  setPage(1);
                }}
                className={`${control} mt-1 w-full`}
              >
                <option value="">{filter.allLabel ?? `All ${filter.label.toLowerCase()}`}</option>
                {filter.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        ))}
        {hasFilters &&
          (glass ? (
            <GlassButton
              type="button"
              icon={<X size={14} />}
              onClick={() => {
                setQuery("");
                setSelected({});
                setPage(1);
              }}
            >
              Clear filters
            </GlassButton>
          ) : (
            <button
              type="button"
              className={action}
              onClick={() => {
                setQuery("");
                setSelected({});
                setPage(1);
              }}
            >
              <X size={14} /> Clear filters
            </button>
          ))}
      </div>
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-y px-4 py-2 text-xs sm:px-5 ${glass ? "border-[var(--lg-separator)] bg-[var(--lg-within)] text-[var(--lg-muted)]" : "border-slate-200 bg-slate-50 text-slate-600"}`}
      >
        <p role="status" aria-live="polite">
          {filtered.length.toLocaleString()} of {rows.length.toLocaleString()} results
          {deferredQuery !== query ? " · Searching…" : ""}
        </p>
        <label className="flex items-center gap-2">
          Rows per page{" "}
          {glass ? (
            <GlassClassSelect
              label={`${title} rows per page`}
              size="sm"
              className="w-20"
              value={String(size)}
              onValueChange={(value) => {
                setSize(Number(value));
                setPage(1);
              }}
              options={[25, 50, 100].map((n) => ({ value: String(n), label: String(n) }))}
            />
          ) : (
            <select
              aria-label={`${title} rows per page`}
              className="min-h-8 rounded border border-slate-300 bg-white/80 px-2"
              value={size}
              onChange={(e) => {
                setSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {[25, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
        </label>
      </div>
      {!mobileCards && (
        <p className="border-b border-slate-100 px-4 py-2 text-xs text-slate-600 md:hidden">
          Scroll the table sideways to see all columns.
        </p>
      )}
      <div
        className="max-h-[38rem] overflow-auto overscroll-contain"
        tabIndex={0}
        role="region"
        aria-label={`${title} table; scroll for more columns`}
      >
        <table
          role="table"
          className={`w-full min-w-[800px] border-separate border-spacing-0 text-left text-sm ${mobileCards ? "portal-roster-table" : ""}`}
        >
          <caption className="sr-only">{title}</caption>
          <thead
            role="rowgroup"
            className={
              glass
                ? "sticky top-0 z-10 bg-[var(--lg-surface)] text-xs text-[var(--lg-muted)] backdrop-blur-md"
                : "sticky top-0 z-10 bg-slate-50 text-xs text-slate-600"
            }
          >
            <tr role="row">
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={
                    sort.id === column.id
                      ? sort.direction === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                  className={`whitespace-nowrap border-b border-slate-200 px-4 py-1 font-medium ${column.className ?? ""}`}
                >
                  {column.value ? (
                    <button
                      type="button"
                      className="flex min-h-10 items-center gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                      onClick={() => {
                        setSort({
                          id: column.id,
                          direction:
                            sort.id === column.id && sort.direction === "asc" ? "desc" : "asc",
                        });
                        setPage(1);
                      }}
                    >
                      {column.label}
                      {sort.id === column.id ? (
                        sort.direction === "asc" ? (
                          <ArrowUp size={13} />
                        ) : (
                          <ArrowDown size={13} />
                        )
                      ) : (
                        <ArrowUpDown size={13} className="text-slate-400" />
                      )}
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {filtered.slice(window.start, window.end).map((row) => (
              <tr
                role="row"
                key={rowKey(row)}
                className="group align-top even:bg-slate-50/60 hover:bg-sky-50/60"
              >
                {columns.map((column, index) => (
                  <td
                    role="cell"
                    data-label={column.label}
                    key={column.id}
                    className={`border-b border-slate-100 px-4 py-3 text-slate-700 ${column.className ?? ""}`}
                  >
                    {index === 0 && onRowOpen ? (
                      <button
                        type="button"
                        aria-label={rowLabel?.(row)}
                        onClick={() => onRowOpen(row)}
                        className="min-h-11 text-left font-semibold text-sky-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                      >
                        {column.render(row)}
                      </button>
                    ) : (
                      column.render(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <div className="px-5 py-12 text-center">
            <p className="font-medium text-slate-800">
              {rows.length ? "No matching records" : empty}
            </p>
            {rows.length > 0 && (
              <p className="mt-2 text-sm text-slate-600">
                Try a different search or clear the filters.
              </p>
            )}
          </div>
        )}
      </div>
      <nav
        aria-label={`${title} pagination`}
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
      >
        <p className="text-xs tabular-nums text-slate-600">
          {filtered.length
            ? `${window.start + 1}–${window.end} of ${filtered.length.toLocaleString()}`
            : "0 results"}
        </p>
        <div className="flex items-center gap-2">
          {glass ? (
            <GlassButton
              type="button"
              aria-label={`${title} previous page`}
              className="aura-glass-icon"
              disabled={window.page === 1}
              onClick={() => setPage(window.page - 1)}
              icon={<ChevronLeft size={16} />}
            />
          ) : (
            <button
              type="button"
              aria-label={`${title} previous page`}
              className={action}
              disabled={window.page === 1}
              onClick={() => setPage(window.page - 1)}
            >
              <ChevronLeft size={16} />
            </button>
          )}
          <label
            className={`flex items-center gap-2 text-xs ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
          >
            Page{" "}
            {glass ? (
              <GlassClassSelect
                label={`${title} page`}
                size="sm"
                className="w-20"
                value={String(window.page)}
                onValueChange={(value) => setPage(Number(value))}
                options={Array.from({ length: window.pages }, (_, i) => ({
                  value: String(i + 1),
                  label: String(i + 1),
                }))}
              />
            ) : (
              <select
                aria-label={`${title} page`}
                className={`${control} min-w-16 px-2`}
                value={window.page}
                onChange={(e) => setPage(Number(e.target.value))}
              >
                {Array.from({ length: window.pages }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            )}
            <span>of {window.pages}</span>
          </label>
          {glass ? (
            <GlassButton
              type="button"
              aria-label={`${title} next page`}
              className="aura-glass-icon"
              disabled={window.page === window.pages}
              onClick={() => setPage(window.page + 1)}
              icon={<ChevronRight size={16} />}
            />
          ) : (
            <button
              type="button"
              aria-label={`${title} next page`}
              className={action}
              disabled={window.page === window.pages}
              onClick={() => setPage(window.page + 1)}
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </nav>
    </section>
  );
}
