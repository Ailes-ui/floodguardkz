import { describe,expect,it } from "vitest";
import { stationInput,csvCell } from "@/lib/floodguard/station-input";
import { realRisk } from "@/lib/floodguard/readings";
const station={id:"NURA_01",name:"Нура",latitude:null,longitude:null,warning_level:null,critical_level:null};
describe("station configuration",()=>{
 it("requires paired coordinates",()=>{expect(stationInput.safeParse({...station,latitude:50}).success).toBe(false);});
 it("critical threshold must exceed warning threshold",()=>{expect(stationInput.safeParse({...station,warning_level:300,critical_level:230}).success).toBe(false);expect(stationInput.safeParse({...station,warning_level:230,critical_level:300}).success).toBe(true);});
 it("thresholds are optional and are never seeded from demo",()=>{expect(stationInput.parse(station).warning_level).toBeNull();});
 it("CSV neutralizes spreadsheet formulas and escapes quotes",()=>{expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');});
});
describe("risk on real readings",()=>{
 const now=Date.now();const s={water_level:318,warning_level:230,critical_level:300,measured_at:new Date(now).toISOString(),signal_status:"online",sensor_status:"ok"};
 it("no configured thresholds means unknown risk",()=>{expect(realRisk({...s,warning_level:null,critical_level:null},now)).toBe("unknown");});
 it("stale or faulty readings never imply current risk",()=>{expect(realRisk({...s,measured_at:new Date(now-900001).toISOString()},now)).toBe("unknown");expect(realRisk({...s,sensor_status:"error"},now)).toBe("unknown");});
 it("configured thresholds determine current risk",()=>{expect(realRisk(s,now)).toBe("critical");expect(realRisk({...s,water_level:250},now)).toBe("attention");expect(realRisk({...s,water_level:178},now)).toBe("normal");});
});
