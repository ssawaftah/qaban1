import { type PagesContext } from "./types.ts";
import { json, badRequest, notFound } from "./http.ts";
import { asText } from "./validation.ts";
import { derivePassword, sha256Hex, constantTimeTextEqual } from "./crypto.ts";
import {
  SESSION_TTL_SECONDS,
  setSessionCookie,
  clearSessionCookie,
  sessionTokenHash,
  hasActiveSession,
} from "./sessions.ts";
import { loginClientHash, activeLoginLockSeconds, recordLoginFailure } from "./login-limits.ts";

export async function handleAuth(
  context: PagesContext,
  pathname: string,
  basePath: string,
): Promise<Response> {
  const { request, env } = context;
  const method = request.method.toUpperCase();
  const db = env.DB;

  if (pathname === "/api/auth/logout" && method === "POST") {
    const tokenHash = await sessionTokenHash(request);
    if (tokenHash) {
      await db.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
    }
    return clearSessionCookie(json({ authenticated: false }), basePath);
  }

  if (pathname === "/api/auth/session" && method === "GET") {
    return (await hasActiveSession(db, request))
      ? json({ authenticated: true })
      : json({ authenticated: false }, 401);
  }

  if (pathname === "/api/auth/login" && method === "POST") {
    const clientHash = await loginClientHash(request);
    const now = Math.floor(Date.now() / 1000);
    const lockedSeconds = await activeLoginLockSeconds(db, clientHash, now);
    if (lockedSeconds > 0) {
      const response = json({ error: "محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا." }, 429);
      response.headers.set("retry-after", String(lockedSeconds));
      return response;
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badRequest("بيانات تسجيل الدخول غير صالحة.");
    }
    if (!body || typeof body !== "object") return badRequest("بيانات تسجيل الدخول غير صالحة.");
    const input = body as Record<string, unknown>;
    const username = asText(input.username, 120);
    const password =
      typeof input.password === "string" && input.password.length > 0 && input.password.length <= 256
        ? input.password
        : null;
    if (!username || !password) return badRequest("أدخل اسم المستخدم وكلمة المرور.");

    if (Array.from(password).length < 8 || !/\p{L}/u.test(password) || !/\p{Nd}/u.test(password)) {
      return badRequest("كلمة المرور يجب أن تحتوي على 8 محارف على الأقل، منها حرف ورقم.");
    }
    const user = await db
      .prepare("SELECT password FROM users WHERE username = ?")
      .bind(username)
      .first<{ password: string }>();
    // A direct D1 edit is converted once. Never accept a stored digest as a password.
    const encoded = user?.password.match(/^([^$]+)\$([A-Za-z0-9+/]{43}=)$/);
    const salt = encoded?.[1] ?? crypto.randomUUID();
    const hash = await derivePassword(password, salt);
    const matches = encoded
      ? await constantTimeTextEqual(hash, encoded[2])
      : await constantTimeTextEqual(password, user?.password ?? "");
    if (!matches || !user) {
      const retrySeconds = await recordLoginFailure(db, clientHash, now);
      const response = json(
        {
          error:
            retrySeconds > 0
              ? "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مجددًا."
              : "اسم المستخدم أو كلمة المرور غير صحيحة.",
        },
        retrySeconds > 0 ? 429 : 401,
      );
      if (retrySeconds > 0) response.headers.set("retry-after", String(retrySeconds));
      return response;
    }

    if (!encoded) {
      // Do not overwrite a concurrent password change.
      const result = await db
        .prepare("UPDATE users SET password = ? WHERE username = ? AND password = ?")
        .bind(salt + "$" + hash, username, user.password)
        .run();
      if (result.meta?.changes !== 1) return json({ error: "أعد محاولة تسجيل الدخول." }, 401);
    }

    await db.prepare("DELETE FROM auth_login_attempts WHERE client_hash = ?").bind(clientHash).run();
    await db.prepare("DELETE FROM auth_sessions WHERE expires_at <= ?").bind(now).run();
    const randomBytes = crypto.getRandomValues(new Uint8Array(32));
    const token = Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const tokenHash = await sha256Hex(token);
    const expiresAt = now + SESSION_TTL_SECONDS;
    await db
      .prepare("INSERT INTO auth_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)")
      .bind(tokenHash, new Date(now * 1000).toISOString(), expiresAt)
      .run();

    return setSessionCookie(json({ authenticated: true }), token, basePath);
  }

  return notFound("المسار المطلوب غير موجود.");
}
