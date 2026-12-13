import { type D1Database, type PagesContext } from "./types.ts";
import { json, badRequest } from "./http.ts";
import { asNumber } from "./validation.ts";
import { now } from "./dates.ts";
import { constantTimeTextEqual } from "./crypto.ts";

export async function handleScaleWrite(context: PagesContext): Promise<Response> {
  const allowed = [context.env.SCALE_API_TOKEN, context.env.SCALE_BRIDGE_TOKEN].filter(
    (value): value is string => typeof value === "string" && value.length >= 24,
  );
  if (allowed.length === 0) return json({ error: "Scale integration is not configured." }, 503);
  const authorization = context.request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!provided) return json({ error: "Unauthorized." }, 401);
  const matches = await Promise.all(allowed.map((expected) => constantTimeTextEqual(provided, expected)));
  if (!matches.some(Boolean)) return json({ error: "Unauthorized." }, 401);
  if (!context.request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Expected application/json." }, 415);
  }
  const reader = context.request.body?.getReader();
  if (!reader) return badRequest("Invalid JSON body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      return json({ error: "Scale payload too large." }, 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return badRequest("Invalid JSON body.");
    body = parsed as Record<string, unknown>;
  } catch {
    return badRequest("Invalid JSON body.");
  }
  const weightKg = asNumber(body.weightKg);
  // Preserve the signed live reading, including negative zero-offset readings.
  // Operation creation keeps its separate positive-weight validation.
  if (weightKg === null || weightKg < -200000 || weightKg > 200000) return badRequest("Invalid weightKg.");
  let timestamp = now();
  if (body.sampledAt !== undefined) {
    if (typeof body.sampledAt !== "string") return badRequest("Invalid sampledAt.");
    const sampled = Date.parse(body.sampledAt);
    const age = Date.now() - sampled;
    if (!Number.isFinite(sampled) || age > 15000 || age < -30000)
      return json({ error: "Stale or invalid scale sample." }, 422);
    timestamp = new Date(sampled).toISOString();
  }
  const result = await context.env.DB.prepare(
    "INSERT INTO scale_latest (id, weight_kg, received_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET weight_kg = excluded.weight_kg, received_at = excluded.received_at WHERE excluded.received_at >= scale_latest.received_at",
  )
    .bind(weightKg, timestamp)
    .run();
  if (result.meta?.changes === 0) return json({ error: "Out-of-order scale sample." }, 409);
  return json({ accepted: true, weightKg, receivedAt: timestamp });
}

export async function latestWeight(db: D1Database): Promise<Response> {
  const row = await db
    .prepare("SELECT weight_kg AS weightKg, received_at AS receivedAt FROM scale_latest WHERE id = 1")
    .first<{ weightKg: number; receivedAt: string }>();
  return json(row ?? { weightKg: null, receivedAt: null });
}
