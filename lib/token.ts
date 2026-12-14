import { SignJWT, jwtVerify } from "jose";

export type TokenPayload = { sub: string; role: string };
export const SESSION_DAYS = 7;

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32 || s.includes("change-me")) throw new Error("AUTH_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

export function signToken(p: TokenPayload) {
  return new SignJWT({ role: p.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload.sub ? { sub: payload.sub, role: String(payload.role) } : null;
  } catch {
    return null;
  }
}
