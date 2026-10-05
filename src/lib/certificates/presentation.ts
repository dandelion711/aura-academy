// A public canonical origin keeps certificates scanned from development machines usable.
export const certificatePublicOrigin = "https://aura-academy.yaroslav-dolzhenkov.workers.dev";

export function certificateVerificationUrl(token: string) {
  return `${certificatePublicOrigin}/verify/${encodeURIComponent(token)}`;
}

export function certificateBackground(language: string) {
  return ["zh", "zho", "chi"].includes(language.toLowerCase())
    ? "/certificates/chinese-background.png"
    : "/certificates/english-background.png";
}

// Issued documents stay in English, including their course language label.
// Intl recognizes both current ISO codes and historical three-letter serial codes.
const languageNames = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" });
export function certificateLanguageName(code: string) {
  const normalized = code.trim().toLowerCase();
  try {
    return languageNames.of(normalized) ?? code;
  } catch {
    return code;
  }
}
