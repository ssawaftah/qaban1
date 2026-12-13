import { type MixerRow, type OperationRow, type D1Database } from "./types.ts";

export async function getMixer(db: D1Database, id: number): Promise<MixerRow | null> {
  return db
    .prepare(
      `SELECT id, vehicle_number AS vehicleNumber, driver_name AS driverName,
              tare_weight_kg AS tareWeightKg, tare_weighed_at AS tareWeighedAt,
              created_at AS createdAt, updated_at AS updatedAt
       FROM mixers WHERE id = ?`,
    )
    .bind(id)
    .first<MixerRow>();
}

export async function getOperation(db: D1Database, id: number): Promise<OperationRow | null> {
  return db
    .prepare(
      `SELECT id, operation_date AS operationDate, mixer_id AS mixerId,
              vehicle_number AS vehicleNumber, driver_name AS driverName,
              customer_name AS customerName, gross_weight_kg AS grossWeightKg,
              tare_weight_kg AS tareWeightKg, concrete_weight_kg AS concreteWeightKg,
              created_at AS createdAt, updated_at AS updatedAt
       FROM operations WHERE id = ?`,
    )
    .bind(id)
    .first<OperationRow>();
}
