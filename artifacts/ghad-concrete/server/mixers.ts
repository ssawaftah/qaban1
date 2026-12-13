import { type MixerRow, type D1Database } from "./types.ts";
import { json, badRequest, notFound, conflict, serverError, parseBody } from "./http.ts";
import { asNumber, asText, isDateOnly } from "./validation.ts";
import { now } from "./dates.ts";
import { getMixer } from "./records.ts";

async function createMixer(db: D1Database, request: Request): Promise<Response> {
  const body = await parseBody(request);
  if (!body) return badRequest("تعذر قراءة بيانات الآلية.");
  const vehicleNumber = asText(body.vehicleNumber, 30);
  const driverName = asText(body.driverName, 100);
  const tareWeightKg = asNumber(body.tareWeightKg);
  const tareWeighedAt = body.tareWeighedAt;
  if (
    !vehicleNumber ||
    !driverName ||
    tareWeightKg === null ||
    tareWeightKg <= 0 ||
    !isDateOnly(tareWeighedAt)
  ) {
    return badRequest("تحقق من رقم الآلية واسم السائق والوزن وتاريخ التوزين.");
  }

  const timestamp = now();
  try {
    const result = await db
      .prepare(
        `INSERT INTO mixers
          (vehicle_number, driver_name, tare_weight_kg, tare_weighed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(vehicleNumber, driverName, tareWeightKg, tareWeighedAt, timestamp, timestamp)
      .run();
    const mixer = await getMixer(db, Number(result.meta?.last_row_id));
    return mixer ? json(mixer, 201) : serverError("تعذرت قراءة الآلية بعد حفظها.");
  } catch (error) {
    if (String(error).toLowerCase().includes("unique")) {
      return conflict("رقم الآلية مسجل مسبقًا.");
    }
    throw error;
  }
}

async function updateMixer(db: D1Database, request: Request, id: number): Promise<Response> {
  const body = await parseBody(request);
  if (!body) return badRequest("تعذر قراءة بيانات الآلية.");
  const vehicleNumber = asText(body.vehicleNumber, 30);
  const driverName = asText(body.driverName, 100);
  if (!vehicleNumber || !driverName) {
    return badRequest("رقم الآلية واسم السائق مطلوبان.");
  }
  try {
    const result = await db
      .prepare("UPDATE mixers SET vehicle_number = ?, driver_name = ?, updated_at = ? WHERE id = ?")
      .bind(vehicleNumber, driverName, now(), id)
      .run();
    if (!result.meta?.changes) return notFound("الآلية غير موجودة.");
    const mixer = await getMixer(db, id);
    return mixer ? json(mixer) : notFound("الآلية غير موجودة.");
  } catch (error) {
    if (String(error).toLowerCase().includes("unique")) {
      return conflict("رقم الآلية مسجل مسبقًا.");
    }
    throw error;
  }
}

async function updateTare(db: D1Database, request: Request, id: number): Promise<Response> {
  const body = await parseBody(request);
  if (!body) return badRequest("تعذر قراءة بيانات الوزن.");
  const tareWeightKg = asNumber(body.tareWeightKg);
  if (tareWeightKg === null || tareWeightKg <= 0 || !isDateOnly(body.tareWeighedAt)) {
    return badRequest("أدخل وزنًا فارغًا صحيحًا وتاريخ التوزين.");
  }
  const result = await db
    .prepare("UPDATE mixers SET tare_weight_kg = ?, tare_weighed_at = ?, updated_at = ? WHERE id = ?")
    .bind(tareWeightKg, body.tareWeighedAt, now(), id)
    .run();
  if (!result.meta?.changes) return notFound("الآلية غير موجودة.");
  const mixer = await getMixer(db, id);
  return mixer ? json(mixer) : notFound("الآلية غير موجودة.");
}

export async function handleMixers(db: D1Database, request: Request, pathname: string): Promise<Response> {
  const method = request.method.toUpperCase();
  if (pathname === "/api/mixers" && method === "GET") {
    const rows = await db
      .prepare(
        `SELECT id, vehicle_number AS vehicleNumber, driver_name AS driverName,
                tare_weight_kg AS tareWeightKg, tare_weighed_at AS tareWeighedAt,
                created_at AS createdAt, updated_at AS updatedAt
         FROM mixers ORDER BY vehicle_number COLLATE NOCASE`,
      )
      .all<MixerRow>();
    return json(rows.results ?? []);
  }
  if (pathname === "/api/mixers" && method === "POST") {
    return createMixer(db, request);
  }

  const tareMatch = pathname.match(/^\/api\/mixers\/(\d+)\/tare$/);
  if (tareMatch && method === "POST") {
    return updateTare(db, request, Number(tareMatch[1]));
  }
  const mixerMatch = pathname.match(/^\/api\/mixers\/(\d+)$/);
  if (mixerMatch) {
    const id = Number(mixerMatch[1]);
    if (method === "PATCH") return updateMixer(db, request, id);
    if (method === "DELETE") {
      const result = await db.prepare("DELETE FROM mixers WHERE id = ?").bind(id).run();
      return result.meta?.changes ? json(null, 204) : notFound("الآلية غير موجودة.");
    }
  }
  return notFound("المسار المطلوب غير موجود.");
}
