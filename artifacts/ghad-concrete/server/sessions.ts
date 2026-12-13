import { type D1Database } from "./types.ts";
import { sha256Hex } from "./crypto.ts";

const SESSION_COOKIE = "ghad_session_v2";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;
interface AuthSessionRow {
  expiresAt: number;
}

function cookieValue(request: Request, name: string): string | null {
  const prefix = `${name}=`;
  const item = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return item ? item.slice(prefix.length) : null;
}

function cookiePath(basePath: string): string {
  return basePath ? `${basePath}/` : "/";
}

export function setSessionCookie(response: Response, token: string, basePath: string): Response {
  response.headers.set(
    "set-cookie",
    `${SESSION_COOKIE}=${token}; Path=${cookiePath(basePath)}; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
  return response;
}

export function clearSessionCookie(response: Response, basePath: string): Response {
  response.headers.set(
    "set-cookie",
    `${SESSION_COOKIE}=; Path=${cookiePath(basePath)}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
  return response;
}

export async function sessionTokenHash(request: Request): Promise<string | null> {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return sha256Hex(token);
}

export async function hasActiveSession(db: D1Database, request: Request): Promise<boolean> {
  const tokenHash = await sessionTokenHash(request);
  if (!tokenHash) return false;
  const session = await db
    .prepare("SELECT expires_at AS expiresAt FROM auth_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<AuthSessionRow>();
  if (!session) return false;
  if (session.expiresAt > Math.floor(Date.now() / 1000)) return true;
  await db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
  return false;
}
