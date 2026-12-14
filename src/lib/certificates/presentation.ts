// A public canonical origin keeps certificates scanned from development machines usable.
export const certificatePublicOrigin = "https://aura-academy.uk";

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

// Extract only an academy lookup value. Never navigate to a pasted URL.
export function certificateLookup(value: string) {
  let token = value.trim();
  const prefix = certificatePublicOrigin + "/verify/";
  if (token.startsWith(prefix))
    token = token.slice(prefix.length).split(/[?#]/)[0].replace(/\/$/, "");
  if (!/^[a-zA-Z0-9_-]{1,36}$/.test(token)) return null;
  return /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(token)
    ? token.toLowerCase()
    : token.toUpperCase();
}
