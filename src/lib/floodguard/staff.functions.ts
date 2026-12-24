import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { stationInput } from "./station-input";
export const getStaff = createServerFn({method:"GET"}).middleware([requireSupabaseAuth])
.inputValidator(z.object({ station:z.string().regex(/^[A-Za-z0-9_-]{0,64}$/).default(""), before:z.string().datetime({offset:true}).optional(), beforeId:z.string().uuid().optional(), userPage:z.number().int().min(1).max(10000).default(1) }))
.handler(async ({context,data})=>{
  const {data:roles,error}=await context.supabase.from("user_roles").select("role").eq("user_id",context.userId);
  if(error || !roles?.length) throw new Error("Нет доступа. Администратор должен назначить роль сотрудника.");
  const admin=roles.some(r=>r.role==="admin");
  const stations=await context.supabase.from("stations").select("*").order("id").limit(100);
  if(stations.error)throw new Error("Не удалось получить станции.");
  const station=data.station || stations.data[0]?.id || "";
  let history=context.supabase.from("sensor_readings").select("*").eq("station_id",station).order("measured_at",{ascending:false}).order("id",{ascending:false}).limit(51);
  if(data.before && data.beforeId)history=history.or(`measured_at.lt.${data.before},and(measured_at.eq.${data.before},id.lt.${data.beforeId})`);
  const [readings,latest,profile]=await Promise.all([history,context.supabase.from("station_latest").select("*"),context.supabase.from("profiles").select("display_name").eq("id",context.userId).single()]);
  if(readings.error || latest.error)throw new Error("Не удалось загрузить показания.");
  let users: {id:string;email:string;name:string;roles:string[]}[]=[];let moreUsers=false;
  if(admin){
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const result=await supabaseAdmin.auth.admin.listUsers({page:data.userPage,perPage:50});
    if(result.error)throw new Error("Не удалось загрузить пользователей.");
    const ids=result.data.users.map(u=>u.id);
    const allRoles=ids.length?await context.supabase.from("user_roles").select("user_id,role").in("user_id",ids):{data:[]};
    const names=ids.length?await context.supabase.from("profiles").select("id,display_name").in("id",ids):{data:[]};
    users=result.data.users.map(u=>({id:u.id,email:u.email??"",name:names.data?.find(p=>p.id===u.id)?.display_name??"",roles:allRoles.data?.filter(r=>r.user_id===u.id).map(r=>r.role)??[]}));moreUsers=result.data.users.length===50;
  }
  return {viewerId:context.userId,admin,name:profile.data?.display_name??"",stations:stations.data,station,readings:(readings.data??[]).slice(0,50),hasMore:(readings.data?.length??0)>50,latest:latest.data??[],users,moreUsers};
});
export const saveStation=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(stationInput).handler(async({context,data})=>{
  const {data:admin,error}=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
  if(error || !admin)throw new Error("Только администратор управляет станциями.");
  const saved=await context.supabase.from("stations").upsert(data);if(saved.error)throw new Error("Не удалось сохранить станцию.");return {ok:true};
});
export const setRole=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(z.object({userId:z.string().uuid(),role:z.enum(["admin","staff","none"])})).handler(async({context,data})=>{
  const {error}=await context.supabase.rpc("set_employee_role",{p_user_id:data.userId,p_role:data.role});if(error)throw new Error("Недостаточно прав или нельзя снять роль последнего администратора.");return {ok:true};
});
