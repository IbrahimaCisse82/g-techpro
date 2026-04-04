
-- Add service_type to interventions
DO $$ BEGIN
  CREATE TYPE public.service_type AS ENUM ('diagnostic', 'depannage');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.interventions ADD COLUMN IF NOT EXISTS service_type public.service_type NOT NULL DEFAULT 'depannage';

-- Add 'demande' to intervention_status enum
ALTER TYPE public.intervention_status ADD VALUE IF NOT EXISTS 'demande' BEFORE 'planifiee';

-- Add intervention_id and validation fields to documents
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS intervention_id uuid REFERENCES public.interventions(id) ON DELETE SET NULL;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS validation_token text UNIQUE;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS validated_at timestamptz;

-- RLS policy for public devis validation via token
CREATE POLICY "Anyone can view document by validation token"
ON public.documents
FOR SELECT
TO anon
USING (validation_token IS NOT NULL);

-- Allow anon to update payment_status via validation token (accept/refuse devis)
CREATE POLICY "Anyone can validate devis by token"
ON public.documents
FOR UPDATE
TO anon
USING (validation_token IS NOT NULL AND type = 'devis')
WITH CHECK (validation_token IS NOT NULL AND type = 'devis');
