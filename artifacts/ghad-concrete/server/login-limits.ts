import { type D1Database } from "./types.ts";
import { sha256Hex } from "./crypto.ts";

const LOGIN_FAILURE_LIMIT = 5;
const LOGIN_LOCK_SECONDS = 15 * 60;

interface LoginAttemptRow {
  firstAttemptAt: number;
  failureCount: number;
  lockedUntil: number;
}

export async function loginClientHash(request: Request): Promise<string> {
  const ipAddress = request.headers.get("cf-connecting-ip")?.trim() || "unknown";
  return sha256Hex(ipAddress);
}

export async function activeLoginLockSeconds(
  db: D1Database,
  clientHash: string,
  now: number,
): Promise<number> {
  const row = await db
    .prepare("SELECT locked_until AS lockedUntil FROM auth_login_attempts WHERE client_hash = ?")
    .bind(clientHash)
    .first<Pick<LoginAttemptRow, "lockedUntil">>();
  return row && row.lockedUntil > now ? row.lockedUntil - now : 0;
}

export async function recordLoginFailure(db: D1Database, clientHash: string, now: number): Promise<number> {
  const current = await db
    .prepare(
      `SELECT first_attempt_at AS firstAttemptAt,
              failure_count AS failureCount,
              locked_until AS lockedUntil
       FROM auth_login_attempts WHERE client_hash = ?`,
    )
    .bind(clientHash)
    .first<LoginAttemptRow>();
  const windowExpired = !current || now - current.firstAttemptAt >= LOGIN_LOCK_SECONDS;
  const previousLockExpired = current?.lockedUntil ? current.lockedUntil <= now : false;
  const resetWindow = windowExpired || previousLockExpired;
  const firstAttemptAt = resetWindow ? now : current.firstAttemptAt;
  const failureCount = resetWindow ? 1 : current.failureCount + 1;
  const lockedUntil = failureCount >= LOGIN_FAILURE_LIMIT ? now + LOGIN_LOCK_SECONDS : 0;

  await db
    .prepare(
      `INSERT INTO auth_login_attempts
         (client_hash, first_attempt_at, failure_count, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(client_hash) DO UPDATE SET
         first_attempt_at = excluded.first_attempt_at,
         failure_count = excluded.failure_count,
         locked_until = excluded.locked_until`,
    )
    .bind(clientHash, firstAttemptAt, failureCount, lockedUntil)
    .run();
  return Math.max(0, lockedUntil - now);
}
