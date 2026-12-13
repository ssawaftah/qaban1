export interface MixerRow {
  id: number;
  vehicleNumber: string;
  driverName: string;
  tareWeightKg: number;
  tareWeighedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface OperationRow {
  id: number;
  operationDate: string;
  mixerId: number | null;
  vehicleNumber: string;
  driverName: string;
  customerName: string;
  grossWeightKg: number;
  tareWeightKg: number;
  concreteWeightKg: number;
  createdAt: string;
  updatedAt: string;
}

interface D1Result<T> {
  results?: T[];
  meta?: { changes?: number; last_row_id?: number };
}

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}

export interface D1Database {
  prepare(query: string): D1Statement;
}

interface Env {
  DB: D1Database;
  APP_BASE_PATH?: string;
  SCALE_API_TOKEN?: string;
  SCALE_BRIDGE_TOKEN?: string;
}

export interface PagesContext {
  request: Request;
  env: Env;
  next: () => Promise<Response>;
}
