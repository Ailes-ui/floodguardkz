import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { CENTER } from "@/lib/floodguard/data";
import { connectionStatus, realRisk } from "@/lib/floodguard/readings";
export type PublicStation = { id: string; name: string; latitude: number | null; longitude: number | null; water_level: number | null; measured_at: string | null; signal_status: string | null; sensor_status: string | null; warning_level: number | null; critical_level: number | null };
export default function StationMap({ stations }: { stations: PublicStation[] }) {
  const withLocation = stations.filter(s => s.latitude != null && s.longitude != null);
  const first = withLocation[0];
  return <MapContainer center={first ? [first.latitude!, first.longitude!] : CENTER} zoom={13} scrollWheelZoom={false} className="h-full w-full"><TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />{withLocation.map(s => {
    const risk = realRisk(s, Date.now());
    const color = risk === "critical" ? "var(--destructive)" : risk === "attention" ? "var(--caution)" : "var(--primary)";
    return <CircleMarker key={s.id} center={[s.latitude!, s.longitude!]} pathOptions={{ color, fillColor: color, fillOpacity: 0.7 }} radius={10}><Popup><p className="font-semibold">{s.name}</p><p>{s.water_level != null ? `${s.water_level} см` : "Нет показаний"}</p><p>{connectionStatus(s, Date.now())}</p><p>{s.measured_at ? new Date(s.measured_at).toLocaleString("ru-RU", { timeZone: "Asia/Almaty" }) : "—"}</p><p>Источник: IoT-станция</p></Popup></CircleMarker>;
  })}</MapContainer>;
}
