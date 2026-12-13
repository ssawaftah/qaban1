import { type PagesContext } from "../server/types.ts";
import { json, notFound, conflict, serverError, normalizeBasePath } from "../server/http.ts";
import { hasActiveSession } from "../server/sessions.ts";
import { handleAuth } from "../server/auth.ts";
import { handleMixers } from "../server/mixers.ts";
import { handleOperations } from "../server/operations.ts";
import { summary } from "../server/summary.ts";
import { handleScaleWrite, latestWeight } from "../server/scale.ts";
import { allowsOrigin } from "../server/origin.ts";

export async function onRequest(context: PagesContext): Promise<Response> {
  const basePath = normalizeBasePath(context.env.APP_BASE_PATH);
  let pathname = new URL(context.request.url).pathname;
  if (basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))) {
    pathname = pathname.slice(basePath.length) || "/";
  }
  if (pathname !== "/api" && !pathname.startsWith("/api/")) {
    return context.next();
  }
  try {
    const method = context.request.method.toUpperCase();
    if (!allowsOrigin(context.request)) {
      return json({ error: "مصدر الطلب غير مسموح." }, 403);
    }
    if (pathname === "/api/healthz" && method === "GET") {
      return json({ status: "ok" });
    }
    if (pathname === "/api/scale/weight" && method === "POST") {
      return await handleScaleWrite(context);
    }
    if (pathname.startsWith("/api/auth/")) {
      return await handleAuth(context, pathname, basePath);
    }
    if (!(await hasActiveSession(context.env.DB, context.request))) {
      return json({ error: "يلزم تسجيل الدخول للوصول إلى البيانات." }, 401);
    }

    const {
      request,
      env: { DB },
    } = context;
    if (pathname === "/api/scale/latest" && method === "GET") return await latestWeight(DB);
    if (pathname === "/api/summary" && method === "GET") return await summary(DB);
    if (pathname === "/api/mixers" || pathname.startsWith("/api/mixers/")) {
      return await handleMixers(DB, request, pathname);
    }
    if (pathname === "/api/operations" || pathname.startsWith("/api/operations/")) {
      return await handleOperations(DB, request, pathname);
    }
    return notFound("المسار المطلوب غير موجود.");
  } catch (error) {
    const message = String(error);
    if (message.toLowerCase().includes("unique")) {
      return conflict("رقم الآلية مسجل مسبقًا.");
    }
    return serverError("حدث خطأ أثناء تنفيذ العملية. حاول مرة أخرى.");
  }
}
