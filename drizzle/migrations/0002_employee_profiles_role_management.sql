CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, display_name text NOT NULL DEFAULT '' CHECK (length(display_name)<=120));
GRANT SELECT,UPDATE ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profile_read ON public.profiles FOR SELECT TO authenticated USING (id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'admin')));
CREATE POLICY profile_update ON public.profiles FOR UPDATE TO authenticated USING (id=(select auth.uid())) WITH CHECK (id=(select auth.uid()));
CREATE FUNCTION public.create_employee_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.profiles(id,display_name) VALUES(NEW.id,left(COALESCE(NEW.raw_user_meta_data->>'display_name',NEW.raw_user_meta_data->>'full_name',''),120)); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.create_employee_profile() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER create_employee_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_employee_profile();
INSERT INTO public.profiles(id,display_name) SELECT id,left(COALESCE(raw_user_meta_data->>'display_name',raw_user_meta_data->>'full_name',''),120) FROM auth.users ON CONFLICT DO NOTHING;
CREATE FUNCTION public.set_employee_role(p_user_id uuid, p_role text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 LOCK TABLE public.user_roles IN SHARE ROW EXCLUSIVE MODE;
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF p_role NOT IN ('admin','staff','none') THEN RAISE EXCEPTION 'Invalid role'; END IF;
 IF p_role <> 'admin' AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_user_id AND role='admin') AND (SELECT count(*) FROM public.user_roles WHERE role='admin')<=1 THEN RAISE EXCEPTION 'Cannot remove last admin'; END IF;
 DELETE FROM public.user_roles WHERE user_id=p_user_id;
 IF p_role <> 'none' THEN INSERT INTO public.user_roles(user_id,role) VALUES(p_user_id,p_role::public.app_role); END IF;
 END $$;
REVOKE ALL ON FUNCTION public.set_employee_role(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_employee_role(uuid,text) TO authenticated,service_role;