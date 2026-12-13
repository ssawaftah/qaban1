import { type D1Database } from "./types.ts";
import { json } from "./http.ts";
import { jordanToday } from "./dates.ts";

export async function summary(db: D1Database): Promise<Response> {
  const today = jordanToday();
  const [operationTotals, mixerTotals] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS totalOperationsCount,
                COALESCE(SUM(concrete_weight_kg), 0) AS totalConcreteKg,
                COALESCE(SUM(CASE WHEN operation_date = ? THEN 1 ELSE 0 END), 0) AS todayOperationsCount,
                COALESCE(SUM(CASE WHEN operation_date = ? THEN concrete_weight_kg ELSE 0 END), 0) AS todayConcreteKg
         FROM operations`,
      )
      .bind(today, today)
      .first<Record<string, number>>(),
    db
      .prepare(
        `SELECT COUNT(*) AS mixerCount,
                COALESCE(SUM(CASE WHEN julianday(?) - julianday(tare_weighed_at) > 30
                                      AND julianday(?) - julianday(tare_weighed_at) < 90
                                  THEN 1 ELSE 0 END), 0) AS dueSoonTareCount,
                COALESCE(SUM(CASE WHEN julianday(?) - julianday(tare_weighed_at) >= 90
                                  THEN 1 ELSE 0 END), 0) AS overdueTareCount
         FROM mixers`,
      )
      .bind(today, today, today)
      .first<Record<string, number>>(),
  ]);
  return json({
    todayOperationsCount: Number(operationTotals?.todayOperationsCount ?? 0),
    todayConcreteKg: Number(operationTotals?.todayConcreteKg ?? 0),
    totalOperationsCount: Number(operationTotals?.totalOperationsCount ?? 0),
    totalConcreteKg: Number(operationTotals?.totalConcreteKg ?? 0),
    mixerCount: Number(mixerTotals?.mixerCount ?? 0),
    dueSoonTareCount: Number(mixerTotals?.dueSoonTareCount ?? 0),
    overdueTareCount: Number(mixerTotals?.overdueTareCount ?? 0),
  });
}
