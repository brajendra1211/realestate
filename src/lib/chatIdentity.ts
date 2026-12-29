import crypto from "crypto";

// Identifies a visitor for the lifetime of one Guddy AI chat only — never a
// real site login/session. Phone OTP verified inline in the chat widget
// (src/app/api/chatbot/verify/route.ts) mints this token; the browser holds
// it in memory and resends it with each /api/chatbot call so get_my_account
// can be scoped to a real, OTP-proven userId without re-verifying every turn.
const TOKEN_TTL_MS = 30 * 60 * 1000;

function deriveKey() {
  // Domain-separated from NextAuth's own use of AUTH_SECRET — same trusted
  // secret, different derived key, so this token can never be confused with
  // (or substituted for) a real session token.
  return crypto.createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}|guddy-chat-identity`).digest();
}

export type ChatIdentity = { userId: string; role: string };

export function signChatIdentity(identity: ChatIdentity): string {
  const payload = JSON.stringify({ ...identity, exp: Date.now() + TOKEN_TTL_MS });
  const payloadB64 = Buffer.from(payload).toString("base64url");
  const sig = crypto.createHmac("sha256", deriveKey()).update(payloadB64).digest("base64url");
  return `${payloadB64}.${sig}`;
}

export function verifyChatIdentity(token: unknown): ChatIdentity | null {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", deriveKey()).update(payloadB64).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (typeof payload.userId !== "string" || typeof payload.role !== "string" || typeof payload.exp !== "number") return null;
    if (Date.now() > payload.exp) return null;
    return { userId: payload.userId, role: payload.role };
  } catch {
    return null;
  }
}
