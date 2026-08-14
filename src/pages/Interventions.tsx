import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fDT } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import Loader from '@/components/Loader';
import SignaturePad from '@/components/SignaturePad';
import { usePlan, isUnlimited } from '@/hooks/usePlan';
import { QUOTA_INTERVENTION_MSG } from '@/lib/planGuards';

interface Props { user: AppUser; }

type InterventionRow = Tables<'interventions'> & {
  clients?: { raison_sociale: string; address?: string | null; city?: string | null; postal_code?: string | null } | null;
  profiles?: { first_name: string; last_name: string } | null;
};

interface TechProfile {
  user_id: string;
  first_name: string;
  last_name: string;
}

interface RapportData {
  travaux_effectues: string;
  pieces_changees: string;
  observations: string;
  duree_heures: number;
  type_resolution: string;
  satisfaction: number | null;
  signature_client: boolean;
  cloture_at?: string;
  photos?: string[];
  signature_dataurl?: string | null;
  signataire_nom?: string;
}

const InterventionsPage: React.FC<Props> = ({ user }) => {
  const [items, setItems] = useState<InterventionRow[]>([]);
  const [clients, setClients] = useState<{ id: string; raison_sociale: string }[]>([]);
  const [techs, setTechs] = useState<TechProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [detailModal, setDetailModal] = useState<InterventionRow | null>(null);
  const [rapportModal, setRapportModal] = useState<InterventionRow | null>(null);
  const [rapportStep, setRapportStep] = useState(1);
  const [rapport, setRapport] = useState<RapportData>({ travaux_effectues: '', pieces_changees: '', observations: '', duree_heures: 1, type_resolution: '', satisfaction: null, signature_client: false });
  const [form, setForm] = useState({ title: '', type: 'Maintenance', priority: 'normale' as string, client_id: '', assigned_to: '', description: '', scheduled_at: '', service_type: 'depannage' as string });
  const canCreate = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);
  const [generatingInvoice, setGeneratingInvoice] = useState(false);
  const [rapportPhotos, setRapportPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [signataireNom, setSignataireNom] = useState('');

  const openItinerary = (c?: { address?: string | null; city?: string | null; postal_code?: string | null; raison_sociale?: string } | null) => {
    if (!c) { toast.error('Aucun client'); return; }
    const parts = [c.address, c.postal_code, c.city].filter(Boolean).join(' ');
    const query = parts || c.raison_sociale || '';
    if (!query) { toast.error('Aucune adresse renseignée pour ce client'); return; }
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const uploadPhoto = async (file: File, interventionId: string) => {
    setUploadingPhoto(true);
    const ext = file.name.split('.').pop();
    const path = `rapports/${interventionId}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('attachments').upload(path, file);
    if (error) { toast.error('Erreur upload'); setUploadingPhoto(false); return; }
    const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path);
    setRapportPhotos(p => [...p, urlData.publicUrl]);
    setUploadingPhoto(false);
    toast.success('Photo ajoutée');
  };

  const generateInvoice = async (item: InterventionRow) => {
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    setGeneratingInvoice(true);
    try {
      // Check if invoice already exists for this intervention
      const { data: existing } = await supabase.from('documents')
        .select('number').eq('intervention_id', item.id).eq('type', 'facture');
      if (existing && existing.length > 0) {
        toast.error(`Une facture existe déjà pour cette intervention (${existing[0].number})`);
        setGeneratingInvoice(false);
        return;
      }

      const rapport = item.rapport_json as unknown as RapportData | null;
      const { data: allFacs } = await supabase.from('documents').select('id').eq('type', 'facture');
      const facNum = 'FAC-' + new Date().getFullYear() + '-' + String((allFacs?.length || 0) + 1).padStart(3, '0');

      // Build line items from rapport
      const lines: { description: string; quantity: number; unit: string; unit_price: number }[] = [];

      if (rapport) {
        // Main service line
        const serviceLabel = item.service_type === 'diagnostic'
          ? 'Diagnostic technique' : 'Intervention / Dépannage';
        lines.push({
          description: `${serviceLabel} — ${item.title}`,
          quantity: rapport.duree_heures || 1,
          unit: 'h',
          unit_price: item.service_type === 'diagnostic' ? 7500 : 12000,
        });

        // Parts/materials from rapport
        if (rapport.pieces_changees?.trim()) {
          rapport.pieces_changees.split('\n').filter(Boolean).forEach(piece => {
            lines.push({ description: piece.trim(), quantity: 1, unit: 'u', unit_price: 0 });
          });
        }
      } else {
        lines.push({ description: `Intervention — ${item.title}`, quantity: 1, unit: 'u', unit_price: 0 });
      }

      const subtotal = lines.reduce((s, l) => s + l.quantity * l.unit_price, 0);
      const taxRate = 18;
      const taxAmount = Math.round(subtotal * taxRate / 100);
      const total = subtotal + taxAmount;

      const { data: doc, error } = await supabase.from('documents').insert({
        company_id: user.company_id,
        number: facNum,
        type: 'facture',
        client_id: item.client_id,
        subtotal,
        tax_rate: taxRate,
        tax_amount: taxAmount,
        total,
        discount_amount: 0,
        notes: rapport
          ? `Facture auto-générée depuis l'intervention "${item.title}". Travaux: ${rapport.travaux_effectues || ''}`
          : `Facture pour l'intervention "${item.title}"`,
        issue_date: new Date().toISOString().slice(0, 10),
        intervention_id: item.id,
      }).select().single();

      if (error || !doc) { toast.error('Erreur: ' + (error?.message || '')); return; }

      if (lines.length > 0) {
        await supabase.from('line_items').insert(
          lines.map(l => ({ document_id: doc.id, description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price }))
        );
      }

      toast.success(`✅ Facture ${facNum} générée avec succès !`);
      setDetailModal(null);
    } catch {
      toast.error('Erreur lors de la génération');
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const load = useCallback(async () => {
    const query = supabase.from('interventions')
      .select('*, clients(raison_sociale, address, city, postal_code)')
      .order('scheduled_at', { ascending: false });
    const { data } = await query;
    setItems((data as unknown as InterventionRow[]) || []);

    const { data: cl } = await supabase.from('clients').select('id, raison_sociale');
    setClients(cl || []);

    const { data: profiles } = await supabase.from('profiles').select('user_id, first_name, last_name')
      .then(async res => {
        const { data: roles } = await supabase.from('user_roles').select('user_id').eq('role', 'technicien');
        const techIds = new Set(roles?.map(r => r.user_id) || []);
        return { data: (res.data?.filter(p => techIds.has(p.user_id)) || []) as TechProfile[] };
      });
    setTechs(profiles || []);
    setLoading(false);
  }, [user.role, user.user_id]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (item: InterventionRow, newStatus: 'planifiee' | 'en_cours' | 'terminee' | 'annulee') => {
    await supabase.from('interventions').update({ status: newStatus }).eq('id', item.id);
    setItems(p => p.map(i => i.id === item.id ? { ...i, status: newStatus } : i));
    if (detailModal?.id === item.id) setDetailModal(p => p ? { ...p, status: newStatus } : null);
    toast.success('Statut mis à jour');
  };

  const openRapport = (item: InterventionRow) => {
    setRapportModal({ ...item }); setRapportStep(1);
    setRapport({ travaux_effectues: '', pieces_changees: '', observations: '', duree_heures: 1, type_resolution: '', satisfaction: null, signature_client: false });
    setRapportPhotos([]);
    setSignatureData(null);
    setSignataireNom('');
    setDetailModal(null);
  };

  const saveRapport = async () => {
    if (!rapportModal) return;
    if (!rapport.travaux_effectues.trim()) { toast.error('Les travaux effectués sont obligatoires'); return; }
    const rapportData: RapportData = {
      ...rapport,
      photos: rapportPhotos,
      cloture_at: new Date().toISOString(),
      signature_dataurl: signatureData,
      signature_client: !!signatureData,
      signataire_nom: signataireNom,
    };
    await supabase.from('interventions').update({ 
      status: 'terminee' as const, 
      rapport_json: rapportData as unknown as Tables<'interventions'>['rapport_json']
    }).eq('id', rapportModal.id);
    setItems(p => p.map(i => i.id === rapportModal.id ? { ...i, status: 'terminee' as const, rapport_json: rapportData as unknown as Tables<'interventions'>['rapport_json'] } : i));
    setRapportModal(null);
    toast.success('✅ Intervention clôturée avec succès !');
  };

  const save = async () => {
    if (!form.title || !form.client_id) { toast.error('Titre et client requis'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    // Vérification du quota mensuel selon le plan d'abonnement
    const { data: quotaOk } = await supabase.rpc('check_intervention_quota', { _company_id: user.company_id });
    if (quotaOk === false) {
      toast.error(QUOTA_INTERVENTION_MSG);
      return;
    }
    const { error } = await supabase.from('interventions').insert({
      title: form.title, type: form.type, priority: form.priority as Tables<'interventions'>['priority'],
      client_id: form.client_id, assigned_to: form.assigned_to || null,
      description: form.description, scheduled_at: form.scheduled_at || null,
      company_id: user.company_id,
      service_type: form.service_type as Tables<'interventions'>['service_type'],
    });
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Intervention planifiée'); setModal(false);
    setForm({ title: '', type: 'Maintenance', priority: 'normale', client_id: '', assigned_to: '', description: '', scheduled_at: '', service_type: 'depannage' });
    load();
    reloadPlan();
  };

  const exportCSV = () => {
    const hd = ['Titre', 'Type', 'Client', 'Technicien', 'Statut', 'Priorité', 'Date'];
    const rows = filtered.map(i => [i.title, i.type, i.clients?.raison_sociale || '', i.profiles ? i.profiles.first_name + ' ' + i.profiles.last_name : '', i.status, i.priority || '', fDT(i.scheduled_at)]);
    const csv = [hd, ...rows].map(r => r.join(';')).join('\n');
    const b = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'interventions.csv'; a.click();
    toast.success('Export CSV téléchargé');
  };

  const FILTERS = [{ k: 'all', l: 'Toutes' }, { k: 'planifiee', l: 'Planifiées' }, { k: 'en_cours', l: 'En cours' }, { k: 'terminee', l: 'Terminées' }, { k: 'annulee', l: 'Annulées' }];
  const { plan, reload: reloadPlan, canCreateIntervention, interventionsNearLimit, interventionsLeft } = usePlan();
  const quotaBlocked = !canCreateIntervention;
  const filtered = filter === 'all' ? items.filter(i => i.status !== 'demande') : items.filter(i => i.status === filter);
  const STEPS = ['Travaux', 'Matériaux', 'Signature'];

  if (loading) return <Loader />;

  const rapportJson = detailModal?.rapport_json as unknown as RapportData | null;
  const planBadge = plan ? (
    <span className={`badge ${quotaBlocked ? 'b-red' : interventionsNearLimit ? 'b-orange' : 'b-gray'}`} title={`Offre ${plan.plan_name}`}>
      {plan.plan_name}
      {!isUnlimited(plan.max_interventions_per_month) && ` · ${plan.used_interventions}/${plan.max_interventions_per_month} ce mois`}
    </span>
  ) : null;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Interventions</div>
          {planBadge}
          <div className="filters">
            {FILTERS.map(f => {
              const cnt = f.k === 'all' ? items.length : items.filter(i => i.status === f.k).length;
              return <button key={f.k} className={`filter-btn${filter === f.k ? ' active' : ''}`} onClick={() => setFilter(f.k)}>
                {f.l} {cnt > 0 && <span style={{ marginLeft: 5, background: 'hsl(var(--surface3))', borderRadius: 5, padding: '0 5px', fontSize: 10, fontWeight: 700 }}>{cnt}</span>}
              </button>;
            })}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={exportCSV}><Ico n="download" size={13} /> CSV</button>
          {canCreate && <button className="btn btn-primary btn-sm" disabled={quotaBlocked}
            title={quotaBlocked ? QUOTA_INTERVENTION_MSG : interventionsLeft != null ? `${interventionsLeft} intervention(s) restante(s) ce mois` : undefined}
            onClick={() => { if (quotaBlocked) { toast.error(QUOTA_INTERVENTION_MSG); return; } setModal(true); }}>
            <Ico n="plus" size={13} /> Planifier</button>}
        </div>
      </div>

      <div className="g-card">
        {filtered.length === 0 ? <div style={{ padding: 32, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention</div>
          : <div className="table-wrap"><table>
            <thead><tr>{['Titre', 'Client', 'Technicien', 'Service', 'Statut', 'Priorité', 'Date', ''].map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{filtered.map(i => (
              <tr key={i.id}>
                <td><div style={{ fontWeight: 700, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.title}</div></td>
                <td style={{ color: 'hsl(var(--text2))', whiteSpace: 'nowrap' }}>{i.clients?.raison_sociale || '—'}</td>
                <td style={{ color: 'hsl(var(--text2))', whiteSpace: 'nowrap', fontSize: 12.5 }}>{i.profiles ? i.profiles.first_name + ' ' + i.profiles.last_name : '—'}</td>
                <td><span className={`badge ${i.service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>{i.service_type === 'diagnostic' ? '🔍 Diag.' : '🔧 Dépan.'}</span></td>
                <td><StatusBadge status={i.status} pulse={i.status === 'en_cours'} /></td>
                <td><span className={`badge ${i.priority === 'urgente' ? 'b-red' : i.priority === 'haute' ? 'b-yellow' : 'b-gray'}`}>{i.priority || 'normale'}</span></td>
                <td style={{ color: 'hsl(var(--text2))', fontSize: 12, whiteSpace: 'nowrap' }}>{fDT(i.scheduled_at)}</td>
                <td><button className="btn btn-ghost btn-xs" onClick={() => setDetailModal(i)}>Détail</button></td>
              </tr>
            ))}</tbody>
          </table></div>}
      </div>

      {/* Detail Modal */}
      {detailModal && (
        <div className="overlay" onClick={() => setDetailModal(null)}>
          <div className="modal" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">{detailModal.title}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  <StatusBadge status={detailModal.status} pulse={detailModal.status === 'en_cours'} />
                  <span className={`badge ${detailModal.service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>{detailModal.service_type === 'diagnostic' ? '🔍 Diagnostic' : '🔧 Dépannage'}</span>
                  <span className={`badge ${detailModal.priority === 'urgente' ? 'b-red' : detailModal.priority === 'haute' ? 'b-yellow' : 'b-gray'}`}>{detailModal.priority || 'normale'}</span>
                </div>
              </div>
              <button className="icon-btn" onClick={() => setDetailModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 16 }}>
              <div className="fin-kpi">
                <div className="fin-kpi-label">Client</div>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{detailModal.clients?.raison_sociale || '—'}</div>
                {(detailModal.clients?.address || detailModal.clients?.city) && (
                  <button
                    onClick={() => openItinerary(detailModal.clients)}
                    style={{ marginTop: 6, fontSize: 11, color: 'hsl(var(--primary))', background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                    title="Ouvrir l'itinéraire dans Google Maps"
                  >
                    📍 {[detailModal.clients?.address, detailModal.clients?.city].filter(Boolean).join(', ')} <span style={{ textDecoration: 'underline' }}>· Itinéraire</span>
                  </button>
                )}
              </div>
              <div className="fin-kpi"><div className="fin-kpi-label">Technicien</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{detailModal.profiles ? detailModal.profiles.first_name + ' ' + detailModal.profiles.last_name : 'Non assigné'}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Date planifiée</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{fDT(detailModal.scheduled_at)}</div></div>
              <div className="fin-kpi"><div className="fin-kpi-label">Type</div><div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{detailModal.type}</div></div>
            </div>
            {detailModal.description && <div style={{ background: 'hsl(var(--surface2))', borderRadius: 10, padding: '12px 14px', marginBottom: 14, fontSize: 13, color: 'hsl(var(--text2))', lineHeight: 1.65, borderLeft: '3px solid hsl(var(--border3))' }}>{detailModal.description}</div>}
            {rapportJson && (
              <div style={{ background: 'rgba(14,165,114,.08)', border: '1px solid rgba(14,165,114,.16)', borderRadius: 10, padding: '13px 15px', marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'hsl(var(--success))', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 8 }}>📋 Rapport de clôture</div>
                <div style={{ fontSize: 13, color: 'hsl(var(--text2))', lineHeight: 1.6, marginBottom: 8 }}>{rapportJson.travaux_effectues}</div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'hsl(var(--text3))' }}>
                  <span>⏱ {rapportJson.duree_heures}h</span>
                  {rapportJson.satisfaction && <span style={{ color: 'hsl(var(--warning))' }}>★ {rapportJson.satisfaction}/5</span>}
                  {rapportJson.signature_client && <span style={{ color: 'hsl(var(--success))' }}>✓ Signé par le client</span>}
                </div>
                {rapportJson.signature_dataurl && (
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid hsl(var(--border))' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--text3))', marginBottom: 6 }}>
                      ✍️ Signature{rapportJson.signataire_nom ? ` — ${rapportJson.signataire_nom}` : ''}
                    </div>
                    <img src={rapportJson.signature_dataurl} alt="Signature client" style={{ maxWidth: 240, height: 'auto', background: '#fff', border: '1px solid hsl(var(--border))', borderRadius: 6, padding: 4 }} />
                  </div>
                )}
                {rapportJson.photos && rapportJson.photos.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--text3))', marginBottom: 6 }}>📷 Photos terrain ({rapportJson.photos.length})</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {rapportJson.photos.map((url: string, i: number) => (
                        <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                          <img src={url} alt={`Photo ${i + 1}`} style={{ width: 70, height: 70, borderRadius: 8, objectFit: 'cover', border: '1px solid hsl(var(--border))' }} />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setDetailModal(null)}>Fermer</button>
              {(detailModal.clients?.address || detailModal.clients?.city) && (
                <button className="btn btn-ghost btn-sm" onClick={() => openItinerary(detailModal.clients)}>
                  🗺️ Itinéraire
                </button>
              )}
              {detailModal.status === 'planifiee' && canCreate && <button className="btn btn-success" onClick={() => changeStatus(detailModal, 'en_cours')}><Ico n="check" size={13} /> Démarrer</button>}
              {detailModal.status === 'en_cours' && <button className="btn btn-primary" onClick={() => openRapport(detailModal)}><Ico n="pen" size={13} /> Rapport de clôture</button>}
              {detailModal.status === 'terminee' && (
                <>
                  <span style={{ fontSize: 12, color: 'hsl(var(--success))', display: 'flex', alignItems: 'center', gap: 5 }}><Ico n="check" size={13} col="hsl(var(--success))" />Terminée</span>
                  {canCreate && (
                    <button className="btn btn-primary btn-sm" disabled={generatingInvoice} onClick={() => generateInvoice(detailModal)}>
                      <Ico n="pen" size={13} /> {generatingInvoice ? 'Génération...' : 'Générer la facture'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rapport Modal */}
      {rapportModal && (
        <div className="overlay">
          <div className="modal" style={{ maxWidth: 580 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <div className="modal-title">Rapport de clôture</div>
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', marginTop: 4 }}>{rapportModal.title} — {rapportModal.clients?.raison_sociale}</div>
              </div>
              <button className="icon-btn" onClick={() => setRapportModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <div className="step-bar">
              {STEPS.map((lbl, idx) => (
                <React.Fragment key={idx}>
                  <div className={`step${rapportStep === idx + 1 ? ' active' : rapportStep > idx + 1 ? ' done' : ''}`}>
                    <div className="step-num">{rapportStep > idx + 1 ? <Ico n="check" size={11} /> : idx + 1}</div>
                    <div className="step-lbl">{lbl}</div>
                  </div>
                  {idx < STEPS.length - 1 && <div className={`step-line${rapportStep > idx + 1 ? ' done' : ''}`} />}
                </React.Fragment>
              ))}
            </div>
            {rapportStep === 1 && (
              <div>
                <div className="form-group"><label className="form-label">Travaux effectués *</label>
                  <textarea className="form-textarea" style={{ minHeight: 120 }} placeholder="Décrivez les travaux..." value={rapport.travaux_effectues} onChange={e => setRapport(p => ({ ...p, travaux_effectues: e.target.value }))} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="form-group"><label className="form-label">Durée (heures)</label>
                    <input className="form-input" type="number" min={0.5} max={24} step={0.5} value={rapport.duree_heures} onChange={e => setRapport(p => ({ ...p, duree_heures: parseFloat(e.target.value) || 1 }))} />
                  </div>
                  <div className="form-group"><label className="form-label">Type de résolution</label>
                    <select className="form-select" value={rapport.type_resolution} onChange={e => setRapport(p => ({ ...p, type_resolution: e.target.value }))}>
                      <option value="">Sélectionner...</option>
                      {['Résolution complète', 'Résolution partielle', 'Mise en sécurité', 'Devis requis'].map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-group"><label className="form-label">Observations</label>
                  <textarea className="form-textarea" style={{ minHeight: 70 }} placeholder="Anomalies, recommandations..." value={rapport.observations} onChange={e => setRapport(p => ({ ...p, observations: e.target.value }))} />
                </div>
              </div>
            )}
            {rapportStep === 2 && (
              <div>
                <div className="form-group"><label className="form-label">Pièces et fournitures</label>
                  <textarea className="form-textarea" style={{ minHeight: 90 }} placeholder="Référence pièces, quantités..." value={rapport.pieces_changees} onChange={e => setRapport(p => ({ ...p, pieces_changees: e.target.value }))} />
                </div>

                {/* Photo upload */}
                <div className="form-group">
                  <label className="form-label">📷 Photos terrain</label>
                  <input type="file" ref={photoInputRef} style={{ display: 'none' }} accept="image/*" multiple onChange={e => {
                    if (e.target.files && rapportModal) {
                      Array.from(e.target.files).forEach(f => uploadPhoto(f, rapportModal.id));
                    }
                    if (photoInputRef.current) photoInputRef.current.value = '';
                  }} />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                    {rapportPhotos.map((url, i) => (
                      <div key={i} style={{ position: 'relative', width: 80, height: 80, borderRadius: 8, overflow: 'hidden', border: '1px solid hsl(var(--border))' }}>
                        <img src={url} alt={`Photo ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button onClick={() => setRapportPhotos(p => p.filter((_, idx) => idx !== i))} style={{ position: 'absolute', top: 2, right: 2, width: 18, height: 18, borderRadius: '50%', background: 'rgba(0,0,0,.6)', color: 'white', border: 'none', cursor: 'pointer', fontSize: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
                      </div>
                    ))}
                    <button onClick={() => photoInputRef.current?.click()} disabled={uploadingPhoto} style={{ width: 80, height: 80, borderRadius: 8, border: '2px dashed hsl(var(--border2))', background: 'transparent', color: 'hsl(var(--text3))', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 11 }}>
                      {uploadingPhoto ? '⏳' : <><Ico n="plus" size={16} />Ajouter</>}
                    </button>
                  </div>
                </div>

                <div className="form-group"><label className="form-label">Satisfaction client</label>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} className={`star-btn${(rapport.satisfaction || 0) >= n ? ' active' : ''}`} onClick={() => setRapport(p => ({ ...p, satisfaction: n }))}>
                        <span style={{ fontSize: 20, lineHeight: 1 }}>{n <= (rapport.satisfaction || 0) ? '★' : '☆'}</span>
                      </button>
                    ))}
                    {rapport.satisfaction && <span style={{ fontSize: 12, color: 'hsl(var(--warning))', fontWeight: 700, marginLeft: 8 }}>{rapport.satisfaction}/5</span>}
                  </div>
                </div>
              </div>
            )}
            {rapportStep === 3 && (
              <div>
                <div style={{ background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 11, padding: '15px 16px', marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'hsl(var(--text3))', textTransform: 'uppercase', letterSpacing: '.7px', marginBottom: 10 }}>Récapitulatif</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {rapport.travaux_effectues && <div style={{ fontSize: 13 }}><span style={{ color: 'hsl(var(--text3))', fontWeight: 700, marginRight: 8 }}>Travaux</span>{rapport.travaux_effectues.slice(0, 90)}</div>}
                    <div style={{ fontSize: 13, display: 'flex', gap: 16 }}>
                      <span><span style={{ color: 'hsl(var(--text3))', fontWeight: 700, marginRight: 6 }}>Durée</span>{rapport.duree_heures}h</span>
                      {rapport.satisfaction && <span><span style={{ color: 'hsl(var(--text3))', fontWeight: 700, marginRight: 6 }}>Note</span>★ {rapport.satisfaction}/5</span>}
                    </div>
                    {rapportPhotos.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <span style={{ color: 'hsl(var(--text3))', fontWeight: 700, fontSize: 13 }}>📷 {rapportPhotos.length} photo(s)</span>
                        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                          {rapportPhotos.map((url, i) => (
                            <img key={i} src={url} alt={`Photo ${i + 1}`} style={{ width: 50, height: 50, borderRadius: 6, objectFit: 'cover' }} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Nom du signataire (client)</label>
                  <input
                    className="form-input"
                    placeholder="Nom et prénom de la personne qui signe..."
                    value={signataireNom}
                    onChange={e => setSignataireNom(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">✍️ Signature du client</label>
                  <SignaturePad onChange={setSignatureData} />
                </div>
              </div>
            )}
            <div className="modal-footer">
              {rapportStep > 1 && <button className="btn btn-ghost" onClick={() => setRapportStep(p => p - 1)}>← Retour</button>}
              <div style={{ flex: 1 }} />
              {rapportStep < 3 ? <button className="btn btn-primary" onClick={() => setRapportStep(p => p + 1)}>Suivant →</button>
                : <button className="btn btn-success" onClick={saveRapport}><Ico n="check" size={13} /> Clôturer l'intervention</button>}
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><div className="modal-title">Planifier une intervention</div><button className="icon-btn" onClick={() => setModal(false)}><Ico n="x" size={16} /></button></div>
            <div className="form-group"><label className="form-label">Titre *</label><input className="form-input" placeholder="Titre..." value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Type</label><select className="form-select" value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>{['Maintenance', 'Dépannage', 'Installation', 'Contrôle'].map(t => <option key={t}>{t}</option>)}</select></div>
              <div className="form-group"><label className="form-label">Priorité</label><select className="form-select" value={form.priority} onChange={e => setForm(p => ({ ...p, priority: e.target.value }))}>{['normale', 'haute', 'urgente'].map(t => <option key={t}>{t}</option>)}</select></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Client *</label><select className="form-select" value={form.client_id} onChange={e => setForm(p => ({ ...p, client_id: e.target.value }))}><option value="">Sélectionner...</option>{clients.map(c => <option key={c.id} value={c.id}>{c.raison_sociale}</option>)}</select></div>
              <div className="form-group"><label className="form-label">Technicien</label><select className="form-select" value={form.assigned_to} onChange={e => setForm(p => ({ ...p, assigned_to: e.target.value }))}><option value="">Sélectionner...</option>{techs.map(t => <option key={t.user_id} value={t.user_id}>{t.first_name} {t.last_name}</option>)}</select></div>
            </div>
            <div className="form-group"><label className="form-label">Date</label><input className="form-input" type="datetime-local" value={form.scheduled_at} onChange={e => setForm(p => ({ ...p, scheduled_at: e.target.value }))} /></div>
            <div className="form-group"><label className="form-label">Description</label><textarea className="form-textarea" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={save}><Ico n="check" size={13} /> Planifier</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InterventionsPage;
