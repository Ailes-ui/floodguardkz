import { z } from "zod";
export const readingSchema = z.object({
  station_id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  water_level: z.number().finite().min(0).max(10000),
  measured_at: z.string().datetime({ offset: true }),
  signal_status: z.enum(["online", "offline", "weak"]),
  sensor_status: z.enum(["ok", "error", "maintenance"]),
}).strict();
export function validReadingTime(time: string, now: number) {
  const t = Date.parse(time);
  return Number.isFinite(t) && t <= now + 300000 && t >= now - 86400000;
}
export function connectionStatus(r: { measured_at: string | null; signal_status: string | null }, now: number) {
  if (!r.measured_at) return "Нет показаний";
  if (now - Date.parse(r.measured_at) > 15 * 60000) return "Нет свежих данных";
  return r.signal_status === "online" ? "В сети" : r.signal_status === "weak" ? "Слабый сигнал" : "Нет связи";
}
export const sensorLabel = (s: string | null) => s === "ok" ? "Исправен" : s === "error" ? "Ошибка датчика" : s === "unavailable" ? "Не работает" : s === "maintenance" ? "Обслуживание" : "Неизвестен";

export function realRisk(s: { water_level: number | null; warning_level: number | null; critical_level: number | null; measured_at: string | null; signal_status: string | null; sensor_status: string | null }, now: number): "unknown" | "normal" | "attention" | "critical" {
  if (s.water_level == null || !s.measured_at || now - Date.parse(s.measured_at) > 900000 || s.sensor_status !== "ok") return "unknown";
  if (s.critical_level != null && s.water_level >= s.critical_level) return "critical";
  if (s.warning_level != null && s.water_level >= s.warning_level) return "attention";
  return s.warning_level == null ? "unknown" : "normal";
}
