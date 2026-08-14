import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD, fDT } from '@/lib/formatters';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';
import { toast } from '@/lib/toast';

type ClientRow = Tables<'clients'>;
type InterventionRow = Tables<'interventions'>;
type DocumentRow = Tables<'documents'>;
type PortalAccessRow = Tables<'client_portal_access'>;

interface Props { client: ClientRow; user: AppUser; onBack: () => void; }

const ClientDetailPage: React.FC<Props> = ({ client, user, onBack }) => {
  const [interventions, setInterventions] = useState<InterventionRow[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [tab, setTab] = useState('overview');
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalLinks, setPortalLinks] = useState<PortalAccessRow[]>([]);

  const loadPortalLinks = useCallback(async () => {
    const { data } = await supabase
      .from('client_portal_access')
      .select('*')
      .eq('client_id', client.id)
      .order('created_at', { ascending: false });
    setPortalLinks(data || []);
  }, [client.id]);

  const generatePortalLink = async () => {
    setPortalBusy(true);
    try {
      const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
      const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 90).toISOString();
      const { error } = await supabase.from('client_portal_access').insert({
        company_id: client.company_id,
        client_id: client.id,
        token,
        email: client.email,
        expires_at: expires,
        revoked: false,
        created_by: user.user_id,
      });
      if (error) throw error;
      const url = `${window.location.origin}/portal?token=${token}`;
      await navigator.clipboard.writeText(url);
      toast.success('Lien portail copié (valide 90 jours)');
      loadPortalLinks();
    } catch (e) {
      toast.error('Erreur : ' + (e as Error).message);
    } finally {
      setPortalBusy(false);
    }
  };

  useEffect(() => {
    supabase.from('interventions').select('*').eq('client_id', client.id).order('scheduled_at', { ascending: false }).then(({ data }) => setInterventions(data || []));
    supabase.from('documents').select('*').eq('client_id', client.id).order('issue_date', { ascending: false }).then(({ data }) => setDocuments(data || []));
    loadPortalLinks();
  }, [client.id, loadPortalLinks]);

  const revokeLink = async (id: string) => {
    if (!confirm('Révoquer ce lien ? Le client ne pourra plus y accéder.')) return;
    const { error } = await supabase.from('client_portal_access').update({ revoked: true }).eq('id', id);
    if (error) { toast.error(error.message); return; }
    toast.success('Lien révoqué');
    loadPortalLinks();
  };

  const renewLink = async (l: PortalAccessRow) => {
    if (!confirm('Renouveler ce lien ? Un nouveau token sera généré (valide 90 jours) et l\'ancien sera révoqué.')) return;
    const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
    const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 90).toISOString();
    const { error: insErr } = await supabase.from('client_portal_access').insert({
      company_id: l.company_id,
      client_id: l.client_id,
      token,
      email: l.email,
      expires_at: expires,
      revoked: false,
      created_by: user.user_id,
    });
    if (insErr) { toast.error(insErr.message); return; }
    await supabase.from('client_portal_access').update({ revoked: true }).eq('id', l.id);
    await navigator.clipboard.writeText(`${window.location.origin}/portal?token=${token}`);
    toast.success('Lien renouvelé et copié ✅');
    loadPortalLinks();
  };

  const copyLink = async (token: string) => {
    await navigator.clipboard.writeText(`${window.location.origin}/portal?token=${token}`);
    toast.success('Lien copié');
  };

  const totalCA = documents.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
  const totalPending = documents.filter(d => d.payment_status === 'en_attente').reduce((s, d) => s + (d.total || 0), 0);
  const totalOverdue = documents.filter(d => d.payment_status === 'retard').reduce((s, d) => s + (d.total || 0), 0);
  const score = client.score_rentabilite || 0;

  // Timeline: merge interventions + documents sorted by date
  const timeline = [
    ...interventions.map(i => ({ type: 'intervention' as const, date: i.scheduled_at || i.created_at, data: i })),
    ...documents.map(d => ({ type: 'document' as const, date: d.issue_date || d.created_at, data: d })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Stats
  const diagCount = interventions.filter(i => i.service_type === 'diagnostic').length;
  const depCount = interventions.filter(i => i.service_type === 'depannage').length;
  const doneCount = interventions.filter(i => i.status === 'terminee').length;
  const devisCount = documents.filter(d => d.type === 'devis').length;
  const factureCount = documents.filter(d => d.type === 'facture').length;

  const TABS = [
    { k: 'overview', l: '📊 Vue d\'ensemble' },
    { k: 'timeline', l: '📅 Chronologie', count: timeline.length },
    { k: 'interventions', l: '🔧 Interventions', count: interventions.length },
    { k: 'documents', l: '📄 Documents', count: documents.length },
    { k: 'portal', l: '🔗 Portail', count: portalLinks.length },
    { k: 'infos', l: 'ℹ️ Informations' }
  ];

  return (
    <div className="fade-up">
      <div className="flex items-center gap-2 cursor-pointer mb-3.5 py-1.5" style={{ color: 'hsl(var(--text2))', fontSize: 13, fontWeight: 700 }} onClick={onBack}>
        <Ico n="arrowLeft" size={14} /> Retour aux clients
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 18, background: 'hsl(var(--surface))', border: '1px solid hsl(var(--border))', borderRadius: 18, padding: 24, marginBottom: 18 }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--grad-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800, color: 'white', flexShrink: 0 }}>
          {(client.raison_sociale[0] || '?').toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{client.raison_sociale}</div>
          <div style={{ color: 'hsl(var(--text2))', fontSize: 13, marginTop: 3 }}>{client.email || '—'} · {client.phone || '—'}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
            <StatusBadge status={client.is_active ? 'active' : 'suspended'} />
            {client.category && <span className="tag">{client.category}</span>}
            {client.city && <span style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>📍 {client.city}</span>}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginBottom: 4 }}>Score rentabilité</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: score >= 80 ? 'hsl(var(--success))' : score >= 50 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))' }}>{score}%</div>
          <button
            className="btn btn-primary"
            style={{ marginTop: 8, fontSize: 12, padding: '6px 12px' }}
            onClick={generatePortalLink}
            disabled={portalBusy}
          >
            🔗 {portalBusy ? '...' : 'Générer lien portail'}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 12, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(16,185,129,.12)' }}><Ico n="finance" size={16} col="hsl(var(--success))" /></div><div className="metric-label">CA Encaissé</div><div className="metric-value" style={{ fontSize: 16, color: 'hsl(var(--success))' }}>{fC(totalCA)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(245,158,11,.12)' }}><Ico n="clock" size={16} col="hsl(var(--warning))" /></div><div className="metric-label">En attente</div><div className="metric-value" style={{ fontSize: 16, color: 'hsl(var(--warning))' }}>{fC(totalPending)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(239,68,68,.12)' }}><Ico n="alert" size={16} col="hsl(var(--destructive))" /></div><div className="metric-label">En retard</div><div className="metric-value" style={{ fontSize: 16, color: 'hsl(var(--destructive))' }}>{fC(totalOverdue)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(79,142,247,.12)' }}><Ico n="interventions" size={16} col="hsl(var(--primary))" /></div><div className="metric-label">Interventions</div><div className="metric-value">{interventions.length}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(99,102,241,.12)' }}><Ico n="documents" size={16} col="hsl(var(--accent))" /></div><div className="metric-label">Documents</div><div className="metric-value">{documents.length}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(16,185,129,.12)' }}><Ico n="check" size={16} col="hsl(var(--success))" /></div><div className="metric-label">Terminées</div><div className="metric-value" style={{ color: 'hsl(var(--success))' }}>{doneCount}/{interventions.length}</div></div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 14, borderBottom: '1px solid hsl(var(--border))', overflowX: 'auto' }}>
        {TABS.map(t => (
          <button key={t.k} className={`filter-btn${tab === t.k ? ' active' : ''}`} style={{ borderRadius: '8px 8px 0 0', marginBottom: -1, whiteSpace: 'nowrap' }} onClick={() => setTab(t.k)}>
            {t.l} {t.count !== undefined && <span style={{ marginLeft: 5, opacity: .6 }}>({t.count})</span>}
          </button>
        ))}
      </div>

      {/* Overview */}
      {tab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          {/* Services breakdown */}
          <div className="g-card" style={{ padding: 18 }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 14 }}>📊 Répartition des services</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13 }}>🔍 Diagnostics</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 100, height: 6, background: 'hsl(var(--surface3))', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${interventions.length > 0 ? (diagCount / interventions.length * 100) : 0}%`, height: '100%', background: 'hsl(var(--info))', borderRadius: 3 }} />
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{diagCount}</span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13 }}>🔧 Dépannages</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 100, height: 6, background: 'hsl(var(--surface3))', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${interventions.length > 0 ? (depCount / interventions.length * 100) : 0}%`, height: '100%', background: 'hsl(var(--accent))', borderRadius: 3 }} />
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{depCount}</span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13 }}>📄 Devis</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 100, height: 6, background: 'hsl(var(--surface3))', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${documents.length > 0 ? (devisCount / documents.length * 100) : 0}%`, height: '100%', background: 'hsl(var(--warning))', borderRadius: 3 }} />
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{devisCount}</span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13 }}>🧾 Factures</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 100, height: 6, background: 'hsl(var(--surface3))', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ width: `${documents.length > 0 ? (factureCount / documents.length * 100) : 0}%`, height: '100%', background: 'hsl(var(--success))', borderRadius: 3 }} />
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{factureCount}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="g-card" style={{ padding: 18 }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 14 }}>🕐 Activité récente</div>
            {timeline.slice(0, 6).map((item, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: i < 5 ? '1px solid hsl(var(--border))' : 'none', alignItems: 'center' }}>
                <div style={{ width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, flexShrink: 0, background: item.type === 'intervention' ? 'rgba(79,142,247,.12)' : 'rgba(99,102,241,.12)' }}>
                  {item.type === 'intervention' ? '🔧' : '📄'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.type === 'intervention' ? (item.data as InterventionRow).title : `${(item.data as DocumentRow).type.toUpperCase()} ${(item.data as DocumentRow).number}`}
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                    <StatusBadge status={item.type === 'intervention' ? (item.data as InterventionRow).status : (item.data as DocumentRow).payment_status} />
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'hsl(var(--text3))', whiteSpace: 'nowrap' }}>{fD(item.date)}</div>
              </div>
            ))}
            {timeline.length === 0 && <div style={{ color: 'hsl(var(--text3))', fontSize: 13, textAlign: 'center', padding: 20 }}>Aucune activité</div>}
          </div>
        </div>
      )}

      {/* Timeline */}
      {tab === 'timeline' && (
        <div className="g-card" style={{ padding: 18 }}>
          <div style={{ position: 'relative', paddingLeft: 28 }}>
            {timeline.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucun événement</div>}
            {timeline.map((item, i) => (
              <div key={i} style={{ position: 'relative', paddingBottom: 20, borderLeft: i < timeline.length - 1 ? '2px solid hsl(var(--border))' : 'none', paddingLeft: 20, marginLeft: -20 }}>
                <div style={{ position: 'absolute', left: -9, top: 2, width: 16, height: 16, borderRadius: '50%', background: item.type === 'intervention' ? 'hsl(var(--primary))' : 'hsl(var(--accent))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: 'white' }}>
                  {item.type === 'intervention' ? '🔧' : '📄'}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {item.type === 'intervention'
                        ? (item.data as InterventionRow).title
                        : `${(item.data as DocumentRow).type === 'devis' ? 'Devis' : 'Facture'} ${(item.data as DocumentRow).number}`}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                      {item.type === 'intervention' ? (
                        <>
                          <StatusBadge status={(item.data as InterventionRow).status} />
                          <span className={`badge ${(item.data as InterventionRow).service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>
                            {(item.data as InterventionRow).service_type === 'diagnostic' ? '🔍 Diag.' : '🔧 Dépan.'}
                          </span>
                        </>
                      ) : (
                        <>
                          <StatusBadge status={(item.data as DocumentRow).type} />
                          <StatusBadge status={(item.data as DocumentRow).payment_status} />
                          <span style={{ fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))' }}>{fC((item.data as DocumentRow).total)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: 'hsl(var(--text3))', whiteSpace: 'nowrap', flexShrink: 0 }}>{fD(item.date)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interventions */}
      {tab === 'interventions' && (
        <div className="g-card">
          {interventions.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention</div>
            : interventions.map(i => (
              <div key={i.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderBottom: '1px solid hsl(var(--border))' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', marginTop: 6, background: i.status === 'en_cours' ? 'hsl(var(--warning))' : i.status === 'terminee' ? 'hsl(var(--success))' : 'hsl(var(--primary))' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{i.title}</div>
                  {i.description && <div style={{ fontSize: 12, color: 'hsl(var(--text3))', marginTop: 2, maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.description}</div>}
                  <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    <StatusBadge status={i.status} />
                    <span className={`badge ${i.service_type === 'diagnostic' ? 'b-cyan' : 'b-purple'}`}>{i.service_type === 'diagnostic' ? '🔍 Diag.' : '🔧 Dépan.'}</span>
                    <span className="tag">{i.type}</span>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', whiteSpace: 'nowrap', flexShrink: 0 }}>{fD(i.scheduled_at)}</div>
              </div>
            ))}
        </div>
      )}

      {/* Documents */}
      {tab === 'documents' && (
        <div className="g-card">
          {documents.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucun document</div>
            : <div className="table-wrap"><table>
              <thead><tr>{['N°', 'Type', 'TTC', 'Statut paiement', 'Date'].map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{documents.map(d => (
                <tr key={d.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--primary))' }}>{d.number}</td>
                  <td><StatusBadge status={d.type} /></td>
                  <td style={{ fontWeight: 600 }}>{fC(d.total)}</td>
                  <td><StatusBadge status={d.payment_status} /></td>
                  <td style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{fD(d.issue_date)}</td>
                </tr>
              ))}</tbody>
            </table></div>}
        </div>
      )}

      {/* Portal links */}
      {tab === 'portal' && (
        <div className="g-card">
          {portalLinks.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>
              Aucun lien généré. Cliquez sur "Générer lien portail" pour en créer un.
            </div>
          ) : (
            <div className="table-wrap"><table>
              <thead><tr>{['Créé le', 'Expire le', 'Statut', 'Token', 'Actions'].map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{portalLinks.map(l => {
                const expired = l.expires_at ? new Date(l.expires_at) < new Date() : false;
                const active = !l.revoked && !expired;
                return (
                  <tr key={l.id}>
                    <td style={{ fontSize: 12 }}>{fDT(l.created_at)}</td>
                    <td style={{ fontSize: 12 }}>{l.expires_at ? fD(l.expires_at) : '—'}</td>
                    <td>
                      <span className={`badge ${active ? 'b-green' : l.revoked ? 'b-red' : 'b-yellow'}`}>
                        {l.revoked ? '🚫 Révoqué' : expired ? '⏱ Expiré' : '✅ Actif'}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'monospace', fontSize: 11, color: 'hsl(var(--text3))' }}>
                      {l.token.substring(0, 12)}…
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {active && (
                          <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => copyLink(l.token)}>
                            📋 Copier
                          </button>
                        )}
                        {!l.revoked && (
                          <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 8px', color: 'hsl(var(--warning))' }} onClick={() => renewLink(l)} title="Générer un nouveau token et révoquer celui-ci">
                            🔄 Renouveler
                          </button>
                        )}
                        {!l.revoked && (
                          <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 8px', color: 'hsl(var(--destructive))' }} onClick={() => revokeLink(l.id)}>
                            🚫 Révoquer
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </div>
      )}

      {/* Infos */}
      {tab === 'infos' && (
        <div className="g-card" style={{ padding: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
            {[
              ['Raison sociale', client.raison_sociale], ['SIRET', client.siret || '—'], ['Email', client.email || '—'],
              ['Téléphone', client.phone || '—'], ['Ville', client.city || '—'], ['Code postal', client.postal_code || '—'],
              ['Catégorie', client.category || '—'], ['Statut', client.is_active ? 'Actif' : 'Inactif'],
              ['Créé le', fD(client.created_at)], ['Dernière mise à jour', fD(client.updated_at)],
            ].map(([label, value]) => (
              <div key={label}>
                <div style={{ fontSize: 11, color: 'hsl(var(--text3))', fontWeight: 600, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '.5px' }}>{label}</div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientDetailPage;
