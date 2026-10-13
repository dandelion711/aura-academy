import type { TokenPair } from "./handler.ts";

/** Receipts are short-lived, encrypted, and bound to a hash of the redeeming client's secret. */
export async function createReceiptCipher(serverSecret: string) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(serverSecret),
    "HKDF",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new TextEncoder().encode("aura-pwa-handoff-v1"),
      info: new TextEncoder().encode("redemption-receipt"),
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return {
    async seal(tokens: TokenPair) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = new Uint8Array(
        await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          new TextEncoder().encode(
            JSON.stringify({
              access_token: tokens.access_token,
              refresh_token: tokens.refresh_token,
            }),
          ),
        ),
      );
      return btoa(String.fromCharCode(...iv, ...encrypted));
    },
    async open(receipt: string): Promise<TokenPair> {
      const bytes = Uint8Array.from(atob(receipt), (character) => character.charCodeAt(0));
      const plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: bytes.slice(0, 12) },
        key,
        bytes.slice(12),
      );
      return JSON.parse(new TextDecoder().decode(plaintext));
    },
  };
}
