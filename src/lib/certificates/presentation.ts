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
