import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fC, fD } from '@/lib/formatters';
import Ico from '@/components/Ico';
import StatusBadge from '@/components/StatusBadge';

type ClientRow = Tables<'clients'>;
type InterventionRow = Tables<'interventions'>;
type DocumentRow = Tables<'documents'>;

interface Props { client: ClientRow; user: AppUser; onBack: () => void; }

const ClientDetailPage: React.FC<Props> = ({ client, user, onBack }) => {
  const [interventions, setInterventions] = useState<InterventionRow[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [tab, setTab] = useState('interventions');

  useEffect(() => {
    supabase.from('interventions').select('*').eq('client_id', client.id).order('scheduled_at', { ascending: false }).then(({ data }) => setInterventions(data || []));
    supabase.from('documents').select('*').eq('client_id', client.id).order('issue_date', { ascending: false }).then(({ data }) => setDocuments(data || []));
  }, [client.id]);

  const totalCA = documents.filter(d => d.payment_status === 'paye').reduce((s, d) => s + (d.total || 0), 0);
  const totalPending = documents.filter(d => d.payment_status === 'en_attente').reduce((s, d) => s + (d.total || 0), 0);
  const score = client.score_rentabilite || 0;
  const TABS = [
    { k: 'interventions', l: 'Interventions', count: interventions.length },
    { k: 'documents', l: 'Documents', count: documents.length },
    { k: 'infos', l: 'Informations' }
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
            {client.city && <span style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{client.city}</span>}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginBottom: 4 }}>Score rentabilité</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: score >= 80 ? 'hsl(var(--success))' : score >= 50 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))' }}>{score}%</div>
        </div>
      </div>

      <div className="g4-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 18 }}>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(16,185,129,.12)' }}><Ico n="finance" size={18} col="hsl(var(--success))" /></div><div className="metric-label">CA Encaissé</div><div className="metric-value" style={{ fontSize: 18, color: 'hsl(var(--success))' }}>{fC(totalCA)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(245,158,11,.12)' }}><Ico n="clock" size={18} col="hsl(var(--warning))" /></div><div className="metric-label">En attente</div><div className="metric-value" style={{ fontSize: 18, color: 'hsl(var(--warning))' }}>{fC(totalPending)}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(79,142,247,.12)' }}><Ico n="interventions" size={18} col="hsl(var(--primary))" /></div><div className="metric-label">Interventions</div><div className="metric-value">{interventions.length}</div></div>
        <div className="metric-card"><div className="metric-icon" style={{ background: 'rgba(99,102,241,.12)' }}><Ico n="documents" size={18} col="hsl(var(--accent))" /></div><div className="metric-label">Documents</div><div className="metric-value">{documents.length}</div></div>
      </div>

      <div style={{ display: 'flex', gap: 4, marginBottom: 14, borderBottom: '1px solid hsl(var(--border))' }}>
        {TABS.map(t => (
          <button key={t.k} className={`filter-btn${tab === t.k ? ' active' : ''}`} style={{ borderRadius: '8px 8px 0 0', marginBottom: -1 }} onClick={() => setTab(t.k)}>
            {t.l} {t.count !== undefined && <span style={{ marginLeft: 5, opacity: .6 }}>({t.count})</span>}
          </button>
        ))}
      </div>

      {tab === 'interventions' && (
        <div className="g-card">
          {interventions.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13 }}>Aucune intervention</div>
            : interventions.map(i => (
              <div key={i.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderBottom: '1px solid hsl(var(--border))' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', marginTop: 6, background: i.status === 'en_cours' ? 'hsl(var(--warning))' : i.status === 'terminee' ? 'hsl(var(--success))' : 'hsl(var(--primary))' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{i.title}</div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    <StatusBadge status={i.status} /><span className="tag">{i.type}</span>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'hsl(var(--text2))', whiteSpace: 'nowrap', flexShrink: 0 }}>{fD(i.scheduled_at)}</div>
              </div>
            ))}
        </div>
      )}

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

      {tab === 'infos' && (
        <div className="g-card" style={{ padding: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
            {[
              ['Raison sociale', client.raison_sociale], ['SIRET', client.siret || '—'], ['Email', client.email || '—'],
              ['Téléphone', client.phone || '—'], ['Ville', client.city || '—'], ['Code postal', client.postal_code || '—'],
              ['Catégorie', client.category || '—'], ['Statut', client.is_active ? 'Actif' : 'Inactif'],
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
