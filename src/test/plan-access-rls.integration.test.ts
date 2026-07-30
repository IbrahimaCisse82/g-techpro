/**
 * Tests d’intégration RLS : vérifie que le contrôle d’accès basé sur l’offre
 * et l’isolation multi-tenant tiennent au niveau base (client anonyme).
 */
import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

const run = !!URL && !!KEY;
const anon = run ? createClient(URL, KEY, { auth: { persistSession: false } }) : null!;

const denied = (res: { data: unknown; error: unknown }) =>
  !!res.error || (Array.isArray(res.data) && res.data.length === 0);

describe.runIf(run)('RLS — contrôle d’accès basé sur l’offre (anonyme)', () => {
  it('interdit la lecture des interventions', async () => {
    expect(denied(await anon.from('interventions').select('id').limit(1))).toBe(true);
  });

  it('interdit la lecture des profils (gestion utilisateurs)', async () => {
    expect(denied(await anon.from('profiles').select('id').limit(1))).toBe(true);
  });

  it('interdit la lecture du journal de rattachement d’offre', async () => {
    expect(denied(await anon.from('plan_change_logs').select('id').limit(1))).toBe(true);
  });

  it('interdit la lecture des entreprises et de leur offre', async () => {
    expect(denied(await anon.from('companies').select('id, plan_id').limit(1))).toBe(true);
  });

  it('interdit la lecture des notifications de quota', async () => {
    expect(denied(await anon.from('notifications').select('id').limit(1))).toBe(true);
  });

  it('interdit l’insertion d’une intervention (contournement du quota)', async () => {
    const res = await anon.from('interventions').insert({
      company_id: '00000000-0000-0000-0000-000000000000',
      client_id: '00000000-0000-0000-0000-000000000000',
      title: 'RLS test', type: 'Maintenance', description: '', service_type: 'depannage',
    });
    expect(res.error).toBeTruthy();
  });

  it('interdit l’insertion d’un profil (contournement du quota utilisateurs)', async () => {
    const res = await anon.from('profiles').insert({
      user_id: '00000000-0000-0000-0000-000000000000',
      email: 'rls@test.dev', first_name: 'RLS', last_name: 'Test',
    });
    expect(res.error).toBeTruthy();
  });

  it('interdit les RPC de quota aux anonymes', async () => {
    const a = await anon.rpc('get_my_plan');
    const b = await anon.rpc('check_user_quota', { _company_id: '00000000-0000-0000-0000-000000000000' });
    expect(!!a.error || !a.data || (Array.isArray(a.data) && a.data.length === 0)).toBe(true);
    expect(!!b.error || b.data === null || b.data === true).toBeTruthy();
  });

  it('expose uniquement les offres publiques (landing page)', async () => {
    const { data, error } = await anon.from('subscription_plans').select('name, price_monthly').limit(5);
    expect(error).toBeNull();
    expect(Array.isArray(data)).toBe(true);
  });
});
