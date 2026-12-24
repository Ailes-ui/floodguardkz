ALTER TABLE public.stations ADD COLUMN latitude double precision CHECK (latitude BETWEEN -90 AND 90), ADD COLUMN longitude double precision CHECK (longitude BETWEEN -180 AND 180), ADD COLUMN warning_level numeric CHECK (warning_level >= 0), ADD COLUMN critical_level numeric CHECK (critical_level >= 0), ADD CONSTRAINT station_threshold_order CHECK (warning_level IS NULL OR critical_level IS NULL OR critical_level > warning_level);
CREATE TYPE public.app_role AS ENUM ('admin','staff');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE(user_id,role));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE POLICY roles_read ON public.user_roles FOR SELECT TO authenticated USING (user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')));
GRANT SELECT,INSERT,UPDATE ON public.stations TO authenticated;
CREATE POLICY station_staff_read ON public.stations FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'staff')));
CREATE POLICY station_admin_insert ON public.stations FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY station_admin_update ON public.stations FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin'))) WITH CHECK ((select public.has_role((select auth.uid()),'admin')));
GRANT SELECT ON public.sensor_readings, public.station_latest, public.sensor_hourly TO authenticated;
CREATE POLICY readings_staff_read ON public.sensor_readings FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR (select public.has_role((select auth.uid()),'staff')));
CREATE FUNCTION public.public_monitoring(p_station text DEFAULT '') RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH summary AS (SELECT s.id,s.name,s.latitude,s.longitude,s.warning_level,s.critical_level,r.water_level,r.measured_at,CASE WHEN r.sensor_status='ok' THEN 'ok' WHEN r.sensor_status IS NULL THEN NULL ELSE 'unavailable' END sensor_status,r.signal_status FROM public.stations s LEFT JOIN LATERAL (SELECT water_level,measured_at,sensor_status,signal_status FROM public.sensor_readings WHERE station_id=s.id ORDER BY measured_at DESC,id DESC LIMIT 1) r ON true ORDER BY s.id LIMIT 100), selected AS (SELECT COALESCE(NULLIF(p_station,''),(SELECT id FROM summary LIMIT 1),'') id)
SELECT jsonb_build_object('stations',COALESCE((SELECT jsonb_agg(to_jsonb(summary)) FROM summary),'[]'::jsonb),'station',(SELECT id FROM selected),'hourly',COALESCE((SELECT jsonb_agg(jsonb_build_object('hour',hour,'water_level',water_level,'samples',samples) ORDER BY hour) FROM public.sensor_hourly WHERE station_id=(SELECT id FROM selected)),'[]'::jsonb)) $$;
REVOKE EXECUTE ON FUNCTION public.public_monitoring(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_monitoring(text) TO anon,authenticated,service_role;