/** Quote every CSV cell and neutralize spreadsheet formula injection on text values. */
export function csvCell(value: string | number) {
  const text = String(value);
  const safe =
    typeof value !== "number" && /^[\s\uFEFF]*[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
