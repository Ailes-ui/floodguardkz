CREATE TABLE public.stations (id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{1,64}$'), name text NOT NULL);
GRANT ALL ON public.stations TO service_role;
ALTER TABLE public.stations ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sensor_readings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), station_id text NOT NULL REFERENCES public.stations(id), water_level numeric NOT NULL CHECK (water_level BETWEEN 0 AND 10000), measured_at timestamptz NOT NULL, signal_status text NOT NULL CHECK (signal_status IN ('online','offline','weak')), sensor_status text NOT NULL CHECK (sensor_status IN ('ok','error','maintenance')), UNIQUE (station_id, measured_at));
GRANT ALL ON public.sensor_readings TO service_role;
ALTER TABLE public.sensor_readings ENABLE ROW LEVEL SECURITY;
CREATE INDEX sensor_readings_station_time_idx ON public.sensor_readings(station_id, measured_at DESC, id DESC);
CREATE TABLE public.station_credentials (station_id text PRIMARY KEY REFERENCES public.stations(id), token_hash text NOT NULL CHECK (token_hash ~ '^[a-f0-9]{64}$'), enabled boolean NOT NULL DEFAULT true, last_received_at timestamptz);
GRANT ALL ON public.station_credentials TO service_role;
ALTER TABLE public.station_credentials ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.accept_sensor_reading(p_station_id text, p_token_hash text, p_water_level numeric, p_measured_at timestamptz, p_signal_status text, p_sensor_status text) RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE c public.station_credentials; BEGIN
 SELECT * INTO c FROM public.station_credentials WHERE station_id=p_station_id FOR UPDATE;
 IF NOT FOUND OR NOT c.enabled OR c.token_hash <> p_token_hash THEN RETURN 'unauthorized'; END IF;
 IF p_measured_at > now() + interval '5 minutes' OR p_measured_at < now() - interval '24 hours' THEN RETURN 'invalid_time'; END IF;
 IF EXISTS (SELECT 1 FROM public.sensor_readings WHERE station_id=p_station_id AND measured_at=p_measured_at) THEN RETURN 'duplicate'; END IF;
 IF c.last_received_at > now() - interval '10 seconds' THEN RETURN 'rate_limited'; END IF;
 INSERT INTO public.sensor_readings(station_id,water_level,measured_at,signal_status,sensor_status) VALUES(p_station_id,p_water_level,p_measured_at,p_signal_status,p_sensor_status);
 UPDATE public.station_credentials SET last_received_at=now() WHERE station_id=p_station_id;
 RETURN 'accepted'; END $$;
REVOKE ALL ON FUNCTION public.accept_sensor_reading(text,text,numeric,timestamptz,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_sensor_reading(text,text,numeric,timestamptz,text,text) TO service_role;
CREATE VIEW public.station_latest WITH (security_invoker=true) AS SELECT s.id, s.name, r.water_level, r.measured_at, r.signal_status, r.sensor_status FROM public.stations s LEFT JOIN LATERAL (SELECT water_level, measured_at, signal_status, sensor_status FROM public.sensor_readings WHERE station_id=s.id ORDER BY measured_at DESC, id DESC LIMIT 1) r ON true;
CREATE VIEW public.sensor_hourly WITH (security_invoker=true) AS SELECT station_id, date_trunc('hour',measured_at) AS hour, avg(water_level)::numeric AS water_level, count(*) AS samples FROM public.sensor_readings WHERE measured_at >= now()-interval '24 hours' AND measured_at <= now() GROUP BY station_id,date_trunc('hour',measured_at);
GRANT SELECT ON public.station_latest, public.sensor_hourly TO service_role;