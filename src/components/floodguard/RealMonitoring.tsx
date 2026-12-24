import { lazy, Suspense } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ClientOnly, getRouteApi, Link } from "@tanstack/react-router";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { monitoringQuery } from "@/lib/floodguard/monitoring-query";
import { connectionStatus, sensorLabel, realRisk } from "@/lib/floodguard/readings";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
const route = getRouteApi("/");
const StationMap = lazy(() => import("./StationMap"));
const time = (value: string | null) => value ? new Date(value).toLocaleString("ru-RU", { timeZone: "Asia/Almaty" }) : "—";
export function RealMonitoring() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const query = useSuspenseQuery(monitoringQuery(search.station, search.before, search.beforeId));
  const result = query.data;
  const current = result.stations.find(s => s.id === result.station);
  const now = Date.now();
  const hours = Array.from({ length: 25 }, (_, i) => {
    const at = Math.floor(now / 3600000) * 3600000 - (24 - i) * 3600000;
    const reading = result.hourly.find(r => r.hour && Date.parse(r.hour) === at);
    return { time: time(new Date(at).toISOString()), water_level: reading?.water_level ?? null };
  });
  const notices = result.stations.flatMap(s => {
    const status = connectionStatus(s, now);
    const messages = [];
    if (status !== "В сети") messages.push(`${s.name}: ${status}`);
    const risk = realRisk(s, now);
    if (risk === "attention" || risk === "critical") messages.push(`${s.name}: ${risk === "critical" ? "Критический уровень" : "Повышенный риск"}. Следуйте указаниям ДЧС; при угрозе жизни звоните 112.`);
    return messages.map(text => ({ text, at: s.measured_at }));
  });

  return <section aria-label="Реальный мониторинг" className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-card p-5">
      <div><h2 className="text-xl font-bold">Реальные измерения</h2><p className="text-sm text-muted-foreground">Только показания, принятые от зарегистрированных станций. Время: UTC+5.</p></div>
      <Button variant="outline" disabled={query.isFetching} onClick={() => query.refetch()}>{query.isFetching ? "Обновление…" : "Обновить показания"}</Button>
    </div>
    {result.error && <p role="alert" className="rounded-xl border border-caution/40 bg-caution/10 p-4 text-sm">{result.error}</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="metric-tile rounded-xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">Текущий уровень воды</p><p className="mt-2 text-3xl font-bold text-primary">{current?.water_level != null ? `${current.water_level} см` : "—"}</p><p className="mt-2 text-xs text-muted-foreground">{current?.measured_at ? `Измерено: ${time(current.measured_at)}` : "Нет реальных показаний"}</p>{current && connectionStatus(current, now) === "Нет свежих данных" && <p className="mt-2 text-xs text-caution">Последнее известное значение, не текущий уровень.</p>}</div>
      <div className="metric-tile rounded-xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">Подключение станции</p><p className="mt-2 text-xl font-bold">{current ? connectionStatus(current, now) : "Станция не подключена"}</p><p className="mt-2 text-xs text-muted-foreground">Через 15 минут без показаний данные считаются устаревшими.</p></div>
      <div className="metric-tile rounded-xl border border-border bg-card p-5"><p className="text-sm text-muted-foreground">Состояние датчика</p><p className="mt-2 text-xl font-bold">{sensorLabel(current?.sensor_status ?? null)}</p><p className="mt-2 text-xs text-muted-foreground">Риск оценивается только при настроенных порогах и свежих исправных показаниях.</p></div>
    </div>
    <div className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-4 text-lg font-semibold">Станции</h2>
      {result.stations.length ? <><Select value={result.station} onValueChange={station => navigate({ search: { mode: "real", station } })}><SelectTrigger aria-label="Выбрать станцию" className="max-w-md"><SelectValue /></SelectTrigger><SelectContent className="z-[1100]">{result.stations.map(s => <SelectItem key={s.id} value={s.id!}>{s.name} · {s.id}</SelectItem>)}</SelectContent></Select>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{result.stations.map(s => <div key={s.id} className="rounded-lg border border-border p-3 text-sm"><p className="font-semibold">{s.name} · {s.id}</p><p>{s.water_level != null ? `${s.water_level} см` : "Нет показаний"} · {connectionStatus(s, now)}</p></div>)}</div></> : <p className="text-sm text-muted-foreground">Нет подключённых станций. Демонстрационные точки сюда не переносятся.</p>}
      {result.stations.length === 100 && <p className="mt-2 text-xs text-caution">Показаны первые 100 станций.</p>}
    </div>
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <h2 className="p-5 text-lg font-semibold">Публичная карта станций</h2>
      {result.stations.some(s => s.latitude != null && s.longitude != null) ? <div className="relative z-0 h-[420px]"><ClientOnly fallback={<p className="p-5">Загрузка карты…</p>}><Suspense fallback={<p>Загрузка карты…</p>}><StationMap stations={result.stations} /></Suspense></ClientOnly></div> : <p className="p-5 text-sm text-muted-foreground">Координаты реальных станций ещё не добавлены. Демонстрационные маркеры скрыты.</p>}
    </div>
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <div className="rounded-xl border border-border bg-card p-5"><h2 className="mb-4 text-lg font-semibold">Уровень воды за последние 24 часа</h2>
        {result.hourly.length ? <div className="h-72"><ResponsiveContainer><LineChart data={hours}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="time" fontSize={10} /><YAxis unit=" см" width={65} domain={["auto", "auto"]} /><Tooltip contentStyle={{ background: "var(--popover)", color: "var(--foreground)", borderColor: "var(--border)" }} /><Line dataKey="water_level" name="Средний уровень, см" stroke="var(--primary)" dot connectNulls={false} /></LineChart></ResponsiveContainer></div> : <p className="grid h-48 place-items-center text-sm text-muted-foreground">Нет измерений за последние 24 часа.</p>}
        <p className="mt-3 text-xs text-muted-foreground">Средние значения за час по всем полученным измерениям; пропуски не заменяются демонстрационными данными.</p>
      </div>
      <div className="rounded-xl border border-border bg-card p-5"><h2 className="mb-4 text-lg font-semibold">Уведомления</h2><p className="mb-3 text-xs text-muted-foreground">Технические уведомления по последним показаниям. Это не официальные предупреждения о паводке.</p>{notices.length ? <ul className="space-y-3">{notices.map((n,i) => <li key={i} className="rounded-lg bg-caution/10 p-3 text-sm"><p>{n.text}</p><p className="mt-1 text-xs text-muted-foreground">Последнее измерение: {time(n.at)}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">Нет технических уведомлений.</p>}</div>
    </div>
    <div className="rounded-xl border border-border bg-card p-5"><h2 className="mb-2 font-semibold">Панель сотрудников</h2><p className="text-sm text-muted-foreground">Полная история, подробные уведомления, управление и выгрузка доступны только ответственным специалистам.</p><Link to="/auth" className="mt-3 inline-block text-primary underline">Вход для сотрудников</Link></div>
  </section>;
}
