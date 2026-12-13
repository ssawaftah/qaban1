import { type OperationRow, type D1Database } from "./types.ts";
import { json, badRequest, notFound, serverError, parseBody } from "./http.ts";
import { asNumber, asText, isDateOnly } from "./validation.ts";
import { now } from "./dates.ts";
import { getMixer, getOperation } from "./records.ts";

async function listOperations(db: D1Database, url: URL): Promise<Response> {
  const filters: Array<[string, string, string]> = [];
  const exactTextFilters = [
    ["customerName", "customer_name"],
    ["vehicleNumber", "vehicle_number"],
    ["driverName", "driver_name"],
  ] as const;
  for (const [key, column] of exactTextFilters) {
    const value = url.searchParams.get(key)?.trim();
    if (value) {
      if (value.length > 150) return badRequest("قيمة الفلتر أطول من المسموح.");
      filters.push([`${column} LIKE ? COLLATE NOCASE`, `%${value}%`, key]);
    }
  }

  const dateFrom = url.searchParams.get("dateFrom");
  const dateTo = url.searchParams.get("dateTo");
  if (dateFrom) {
    if (!isDateOnly(dateFrom)) return badRequest("تاريخ البداية غير صحيح.");
    filters.push(["operation_date >= ?", dateFrom, "dateFrom"]);
  }
  if (dateTo) {
    if (!isDateOnly(dateTo)) return badRequest("تاريخ النهاية غير صحيح.");
    filters.push(["operation_date <= ?", dateTo, "dateTo"]);
  }

  const mixerIdValue = url.searchParams.get("mixerId");
  if (mixerIdValue) {
    const mixerId = Number(mixerIdValue);
    if (!Number.isSafeInteger(mixerId) || mixerId <= 0) {
      return badRequest("رقم الآلية المحدد غير صحيح.");
    }
    filters.push(["mixer_id = ?", String(mixerId), "mixerId"]);
  }

  const ranges = [
    ["grossMinKg", "gross_weight_kg", ">="],
    ["grossMaxKg", "gross_weight_kg", "<="],
    ["tareMinKg", "tare_weight_kg", ">="],
    ["tareMaxKg", "tare_weight_kg", "<="],
    ["concreteMinKg", "concrete_weight_kg", ">="],
    ["concreteMaxKg", "concrete_weight_kg", "<="],
  ] as const;
  const values: unknown[] = [];
  const clauses: string[] = [];
  for (const [key, column, operator] of ranges) {
    const raw = url.searchParams.get(key);
    if (raw === null || raw === "") continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      return badRequest("أحد فلاتر الوزن غير صحيح.");
    }
    clauses.push(`${column} ${operator} ?`);
    values.push(value);
  }

  for (const [sql, value] of filters) {
    clauses.push(sql);
    values.push(value);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = await db
    .prepare(
      `SELECT id, operation_date AS operationDate, mixer_id AS mixerId,
              vehicle_number AS vehicleNumber, driver_name AS driverName,
              customer_name AS customerName, gross_weight_kg AS grossWeightKg,
              tare_weight_kg AS tareWeightKg, concrete_weight_kg AS concreteWeightKg,
              created_at AS createdAt, updated_at AS updatedAt
       FROM operations ${where}
       ORDER BY operation_date DESC, id DESC`,
    )
    .bind(...values)
    .all<OperationRow>();
  return json(rows.results ?? []);
}

async function createOperation(db: D1Database, request: Request): Promise<Response> {
  const body = await parseBody(request);
  if (!body) return badRequest("تعذر قراءة بيانات العملية.");
  const operationDate = body.operationDate;
  const mixerId = asNumber(body.mixerId);
  const customerName = asText(body.customerName, 150);
  const grossWeightKg = asNumber(body.grossWeightKg);
  if (
    !isDateOnly(operationDate) ||
    mixerId === null ||
    !Number.isSafeInteger(mixerId) ||
    mixerId <= 0 ||
    !customerName ||
    grossWeightKg === null ||
    grossWeightKg <= 0
  ) {
    return badRequest("تحقق من تاريخ العملية والآلية والعميل والوزن القائم.");
  }
  const mixer = await getMixer(db, mixerId);
  if (!mixer) return notFound("الآلية المختارة غير موجودة.");
  const concreteWeightKg = grossWeightKg - mixer.tareWeightKg;
  if (concreteWeightKg <= 0) {
    return badRequest("الوزن القائم يجب أن يكون أكبر من الوزن الفارغ.");
  }
  const timestamp = now();
  const result = await db
    .prepare(
      `INSERT INTO operations
        (operation_date, mixer_id, vehicle_number, driver_name, customer_name,
         gross_weight_kg, tare_weight_kg, concrete_weight_kg, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      operationDate,
      mixer.id,
      mixer.vehicleNumber,
      mixer.driverName,
      customerName,
      grossWeightKg,
      mixer.tareWeightKg,
      concreteWeightKg,
      timestamp,
      timestamp,
    )
    .run();
  const operation = await getOperation(db, Number(result.meta?.last_row_id));
  return operation ? json(operation, 201) : serverError("تعذرت قراءة العملية بعد حفظها.");
}

async function updateOperation(db: D1Database, request: Request, id: number): Promise<Response> {
  const body = await parseBody(request);
  if (!body) return badRequest("تعذر قراءة بيانات العملية.");
  const operationDate = body.operationDate;
  const mixerId = asNumber(body.mixerId);
  const customerName = asText(body.customerName, 150);
  const grossWeightKg = asNumber(body.grossWeightKg);
  if (
    !isDateOnly(operationDate) ||
    mixerId === null ||
    !Number.isSafeInteger(mixerId) ||
    mixerId <= 0 ||
    !customerName ||
    grossWeightKg === null ||
    grossWeightKg <= 0
  ) {
    return badRequest("تحقق من تاريخ العملية والآلية والعميل والوزن القائم.");
  }
  const existing = await getOperation(db, id);
  if (!existing) return notFound("العملية غير موجودة.");
  const mixer = await getMixer(db, mixerId);
  if (!mixer) return notFound("الآلية المختارة غير موجودة.");
  const sameMixer = existing.mixerId === mixer.id;
  const tareWeightKg = sameMixer ? existing.tareWeightKg : mixer.tareWeightKg;
  const concreteWeightKg = grossWeightKg - tareWeightKg;
  if (concreteWeightKg <= 0) {
    return badRequest("الوزن القائم يجب أن يكون أكبر من الوزن الفارغ.");
  }
  const result = await db
    .prepare(
      `UPDATE operations
       SET operation_date = ?, mixer_id = ?, vehicle_number = ?, driver_name = ?,
           customer_name = ?, gross_weight_kg = ?, tare_weight_kg = ?,
           concrete_weight_kg = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(
      operationDate,
      mixer.id,
      sameMixer ? existing.vehicleNumber : mixer.vehicleNumber,
      sameMixer ? existing.driverName : mixer.driverName,
      customerName,
      grossWeightKg,
      tareWeightKg,
      concreteWeightKg,
      now(),
      id,
    )
    .run();
  if (!result.meta?.changes) return notFound("العملية غير موجودة.");
  const operation = await getOperation(db, id);
  return operation ? json(operation) : notFound("العملية غير موجودة.");
}

export async function handleOperations(
  db: D1Database,
  request: Request,
  pathname: string,
): Promise<Response> {
  const method = request.method.toUpperCase();
  if (pathname === "/api/operations" && method === "GET") {
    return listOperations(db, new URL(request.url));
  }
  if (pathname === "/api/operations" && method === "POST") {
    return createOperation(db, request);
  }
  const operationMatch = pathname.match(/^\/api\/operations\/(\d+)$/);
  if (operationMatch) {
    const id = Number(operationMatch[1]);
    if (method === "PATCH") return updateOperation(db, request, id);
    if (method === "DELETE") {
      const result = await db.prepare("DELETE FROM operations WHERE id = ?").bind(id).run();
      return result.meta?.changes ? json(null, 204) : notFound("العملية غير موجودة.");
    }
  }
  return notFound("المسار المطلوب غير موجود.");
}
