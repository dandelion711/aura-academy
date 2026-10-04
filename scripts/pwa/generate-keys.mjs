import { generateKeyPairSync, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
const subject = process.argv[2];
if (!subject || !/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject)) {
  console.error("Usage: npm run pwa:keys -- mailto:your-school-contact@example.com");
  process.exit(1);
}
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const publicJwk = publicKey.export({ format: "jwk" });
const privateJwk = privateKey.export({ format: "jwk" });
const publicValue = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(publicJwk.x, "base64url"),
  Buffer.from(publicJwk.y, "base64url"),
]).toString("base64url");
// Exclusive creation avoids invalidating already-subscribed devices by accident.
writeFileSync(
  ".env.push.local",
  [
    `WEB_PUSH_PUBLIC_KEY=${publicValue}`,
    `WEB_PUSH_PRIVATE_KEY=${privateJwk.d}`,
    `WEB_PUSH_SUBJECT=${subject}`,
    `WEB_PUSH_JOB_TOKEN=${randomBytes(32).toString("base64url")}`,
    "",
  ].join("\n"),
  { mode: 0o600, flag: "wx" },
);
console.log("Saved server credentials to ignored .env.push.local (private; keep a backup).");
console.log(
  `Add this public build variable to each website host: VITE_WEB_PUSH_PUBLIC_KEY=${publicValue}`,
);
