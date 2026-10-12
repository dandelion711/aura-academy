const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Readable groups, generated exclusively with the browser's cryptographic RNG. */
export function generateStudentPassword(): string {
  const limit = 256 - (256 % alphabet.length);
  for (;;) {
    let characters = "";
    while (characters.length < 18) {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      for (const byte of bytes) {
        // Rejection sampling avoids bias when mapping random bytes to the alphabet.
        if (byte < limit) characters += alphabet[byte % alphabet.length];
        if (characters.length === 18) break;
      }
    }
    if (/[a-z]/.test(characters) && /[A-Z]/.test(characters) && /[0-9]/.test(characters))
      return characters.match(/.{6}/g)!.join("-");
  }
}

export type StudentCredentials = { email: string; password: string };

export function studentAccountReady(account: StudentCredentials & { name: string }): boolean {
  return (
    !!account.name.trim() &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email.trim()) &&
    account.password.length >= 8
  );
}
