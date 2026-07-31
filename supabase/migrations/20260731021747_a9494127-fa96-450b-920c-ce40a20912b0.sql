-- 1. Enums
DO $$ BEGIN
  CREATE TYPE public.subscription_status AS ENUM ('actif','essai','impaye','annule','expire');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.billing_period AS ENUM ('mensuel','annuel');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Colonnes d'abonnement sur companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS subscription_status public.subscription_status NOT NULL DEFAULT 'actif',
  ADD COLUMN IF NOT EXISTS billing_period public.billing_period NOT NULL DEFAULT 'mensuel',
  ADD COLUMN IF NOT EXISTS grace_period_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false;

-- 3. Historique des paiements
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  provider text NOT NULL DEFAULT 'paddle',
  provider_transaction_id text,
  provider_subscription_id text,
  amount bigint NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'EUR',
  billing_period public.billing_period NOT NULL DEFAULT 'mensuel',
  status text NOT NULL DEFAULT 'en_attente',
  event_type text NOT NULL DEFAULT 'paiement',
  period_start date,
  period_end date,
  failure_reason text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.payment_transactions TO authenticated;
GRANT ALL ON public.payment_transactions TO service_role;

ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payment_tx_select_own_company"
  ON public.payment_transactions FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

CREATE INDEX IF NOT EXISTS idx_payment_tx_company ON public.payment_transactions(company_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_tx_provider_id
  ON public.payment_transactions(provider, provider_transaction_id)
  WHERE provider_transaction_id IS NOT NULL;

CREATE TRIGGER update_payment_tx_updated_at
  BEFORE UPDATE ON public.payment_transactions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Application d'un évènement d'abonnement (renouvellement / annulation / échec)
CREATE OR REPLACE FUNCTION public.apply_subscription_event(
  _company_id uuid,
  _event text,
  _plan_id uuid DEFAULT NULL,
  _period public.billing_period DEFAULT 'mensuel',
  _period_end date DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_free_plan uuid;
  v_end date;
BEGIN
  SELECT id INTO v_free_plan FROM public.subscription_plans
    WHERE name = 'Gratuit' AND is_active ORDER BY created_at LIMIT 1;

  IF _event IN ('paiement','renouvellement') THEN
    v_end := COALESCE(
      _period_end,
      CURRENT_DATE + CASE WHEN _period = 'annuel' THEN INTERVAL '1 year' ELSE INTERVAL '1 month' END
    );
    UPDATE public.companies
       SET plan_id = COALESCE(_plan_id, plan_id),
           billing_period = _period,
           subscription_status = 'actif',
           subscription_start = COALESCE(subscription_start, CURRENT_DATE),
           subscription_end = v_end,
           grace_period_ends_at = NULL,
           cancel_at_period_end = false,
           updated_at = now()
     WHERE id = _company_id;

    INSERT INTO public.notifications (company_id, title, body, type)
    VALUES (_company_id, '✅ Abonnement actif',
      'Votre abonnement est actif jusqu''au ' || to_char(v_end, 'DD/MM/YYYY') || '.', 'abonnement');

  ELSIF _event = 'annulation' THEN
    UPDATE public.companies
       SET subscription_status = 'annule',
           cancel_at_period_end = true,
           updated_at = now()
     WHERE id = _company_id;

    INSERT INTO public.notifications (company_id, title, body, type)
    VALUES (_company_id, '⚠️ Abonnement résilié',
      'Votre offre restera active jusqu''à la fin de la période payée, puis basculera sur l''offre Gratuit.', 'abonnement');

  ELSIF _event = 'echec_paiement' THEN
    UPDATE public.companies
       SET subscription_status = 'impaye',
           grace_period_ends_at = now() + INTERVAL '7 days',
           updated_at = now()
     WHERE id = _company_id;

    INSERT INTO public.notifications (company_id, title, body, type)
    VALUES (_company_id, '❌ Échec de paiement',
      'Le paiement de votre abonnement a échoué. Vous disposez de 7 jours pour régulariser avant le retour à l''offre Gratuit.', 'abonnement');

  ELSIF _event = 'retrogradation' THEN
    UPDATE public.companies
       SET plan_id = v_free_plan,
           subscription_status = 'expire',
           billing_period = 'mensuel',
           cancel_at_period_end = false,
           grace_period_ends_at = NULL,
           subscription_end = NULL,
           updated_at = now()
     WHERE id = _company_id;

    INSERT INTO public.notifications (company_id, title, body, type)
    VALUES (_company_id, 'ℹ️ Retour à l''offre Gratuit',
      'Votre entreprise a été rebasculée sur l''offre Gratuit. Les quotas correspondants s''appliquent désormais.', 'abonnement');
  ELSE
    RAISE EXCEPTION 'Évènement d''abonnement inconnu : %', _event;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.apply_subscription_event(uuid, text, uuid, public.billing_period, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_subscription_event(uuid, text, uuid, public.billing_period, date) TO service_role;

-- 5. Routine quotidienne : rétrogradation des abonnements échus
CREATE OR REPLACE FUNCTION public.process_subscription_expiries()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rec RECORD; v_count integer := 0;
BEGIN
  FOR rec IN
    SELECT id FROM public.companies
    WHERE subscription_status IN ('annule','impaye','actif','essai')
      AND (
        (cancel_at_period_end AND subscription_end IS NOT NULL AND subscription_end < CURRENT_DATE)
        OR (subscription_status = 'impaye' AND grace_period_ends_at IS NOT NULL AND grace_period_ends_at < now())
      )
  LOOP
    PERFORM public.apply_subscription_event(rec.id, 'retrogradation');
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

REVOKE EXECUTE ON FUNCTION public.process_subscription_expiries() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_subscription_expiries() TO service_role;

-- 6. Application automatique lors de l'enregistrement d'un paiement
CREATE OR REPLACE FUNCTION public.trg_payment_transaction_apply()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'reussi' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'reussi') THEN
    PERFORM public.apply_subscription_event(
      NEW.company_id,
      CASE WHEN NEW.event_type = 'renouvellement' THEN 'renouvellement' ELSE 'paiement' END,
      NEW.plan_id, NEW.billing_period, NEW.period_end);
  ELSIF NEW.status = 'echoue' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'echoue') THEN
    PERFORM public.apply_subscription_event(NEW.company_id, 'echec_paiement', NEW.plan_id, NEW.billing_period, NEW.period_end);
  ELSIF NEW.status = 'annule' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'annule') THEN
    PERFORM public.apply_subscription_event(NEW.company_id, 'annulation', NEW.plan_id, NEW.billing_period, NEW.period_end);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_payment_tx_apply ON public.payment_transactions;
CREATE TRIGGER trg_payment_tx_apply
  AFTER INSERT OR UPDATE OF status ON public.payment_transactions
  FOR EACH ROW EXECUTE FUNCTION public.trg_payment_transaction_apply();

-- 7. get_my_plan enrichi avec l'état d'abonnement
DROP FUNCTION IF EXISTS public.get_my_plan();
CREATE FUNCTION public.get_my_plan()
RETURNS TABLE(
  plan_id uuid, plan_name text, max_users integer, max_interventions_per_month integer,
  max_storage_gb integer, used_users bigint, used_interventions bigint,
  price_monthly bigint, price_yearly bigint,
  subscription_status public.subscription_status, billing_period public.billing_period,
  subscription_end date, cancel_at_period_end boolean, grace_period_ends_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT sp.id, sp.name, sp.max_users, sp.max_interventions_per_month, sp.max_storage_gb,
    (SELECT COUNT(*) FROM public.profiles p WHERE p.company_id = c.id),
    (SELECT COUNT(*) FROM public.interventions i WHERE i.company_id = c.id AND i.created_at >= date_trunc('month', now())),
    sp.price_monthly, sp.price_yearly,
    c.subscription_status, c.billing_period, c.subscription_end, c.cancel_at_period_end, c.grace_period_ends_at
  FROM public.companies c
  JOIN public.subscription_plans sp ON sp.id = c.plan_id
  WHERE c.id = public.get_user_company_id(auth.uid())
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_plan() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_plan() TO authenticated, service_role;