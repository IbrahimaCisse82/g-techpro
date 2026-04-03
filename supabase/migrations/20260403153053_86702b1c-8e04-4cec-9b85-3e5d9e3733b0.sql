
-- Activity logs table
CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  user_id uuid,
  action text NOT NULL DEFAULT 'create',
  table_name text NOT NULL,
  record_id uuid,
  details jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_logs_company ON public.activity_logs(company_id);
CREATE INDEX idx_activity_logs_created ON public.activity_logs(created_at DESC);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Users can view logs in their company
CREATE POLICY "Users can view activity logs in their company"
ON public.activity_logs FOR SELECT TO authenticated
USING (company_id = get_user_company_id(auth.uid()));

-- Super admins can view all
CREATE POLICY "Super admins can view all activity logs"
ON public.activity_logs FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'super_admin'));

-- Insert policy for triggers (security definer functions will bypass RLS)
CREATE POLICY "System can insert activity logs"
ON public.activity_logs FOR INSERT TO authenticated
WITH CHECK (company_id = get_user_company_id(auth.uid()));

-- Generic log function
CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _action text;
  _record_id uuid;
  _company_id uuid;
  _details jsonb;
  _user_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    _action := 'delete';
    _record_id := OLD.id;
    _company_id := OLD.company_id;
    _user_id := auth.uid();
    _details := jsonb_build_object('table', TG_TABLE_NAME);
  ELSIF TG_OP = 'UPDATE' THEN
    _action := 'update';
    _record_id := NEW.id;
    _company_id := NEW.company_id;
    _user_id := auth.uid();
    _details := jsonb_build_object('table', TG_TABLE_NAME);
  ELSE
    _action := 'create';
    _record_id := NEW.id;
    _company_id := NEW.company_id;
    _user_id := auth.uid();
    _details := jsonb_build_object('table', TG_TABLE_NAME);
  END IF;

  -- Add context based on table
  IF TG_TABLE_NAME = 'clients' THEN
    IF TG_OP = 'DELETE' THEN
      _details := _details || jsonb_build_object('name', OLD.raison_sociale);
    ELSE
      _details := _details || jsonb_build_object('name', NEW.raison_sociale);
    END IF;
  ELSIF TG_TABLE_NAME = 'interventions' THEN
    IF TG_OP = 'DELETE' THEN
      _details := _details || jsonb_build_object('title', OLD.title, 'status', OLD.status);
    ELSE
      _details := _details || jsonb_build_object('title', NEW.title, 'status', NEW.status);
      IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
        _details := _details || jsonb_build_object('old_status', OLD.status);
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'documents' THEN
    IF TG_OP = 'DELETE' THEN
      _details := _details || jsonb_build_object('number', OLD.number, 'type', OLD.type);
    ELSE
      _details := _details || jsonb_build_object('number', NEW.number, 'type', NEW.type, 'total', NEW.total);
    END IF;
  END IF;

  INSERT INTO public.activity_logs (company_id, user_id, action, table_name, record_id, details)
  VALUES (_company_id, _user_id, _action, TG_TABLE_NAME, _record_id, _details);

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

-- Attach triggers
CREATE TRIGGER log_clients_activity
AFTER INSERT OR UPDATE OR DELETE ON public.clients
FOR EACH ROW EXECUTE FUNCTION public.log_activity();

CREATE TRIGGER log_interventions_activity
AFTER INSERT OR UPDATE OR DELETE ON public.interventions
FOR EACH ROW EXECUTE FUNCTION public.log_activity();

CREATE TRIGGER log_documents_activity
AFTER INSERT OR UPDATE OR DELETE ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.log_activity();
