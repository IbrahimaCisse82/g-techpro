import React, { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { toast } from '@/lib/toast';

interface Props { user: AppUser }
interface Row { kind: string; record_id: string; label: string | null; ok: boolean; detail: string }

const Integrity: React.FC<Props> = ({ user }) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);

  const verify = async () => {
    if (!user.company_id) { toast.error('Aucune entreprise sélectionnée'); return; }
    setLoading(true);
    const { data, error } = await supabase.rpc('verify_integrity', { _company_id: user.company_id });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    const list = (data ?? []) as Row[];
    setRows(list);
    const broken = list.filter(r => !r.ok).length;
    if (broken) toast.error(`${broken} rupture(s) détectée(s)`); else toast.success('Chaîne intègre');
  };

  const broken = rows?.filter(r => !r.ok) ?? [];
  const docs = rows?.filter(r => r.kind === 'document').length ?? 0;
  const logs = rows?.filter(r => r.kind === 'journal').length ?? 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Intégrité</div>
          <div className="page-sub">Documents émis et journal d'audit scellés par empreintes chaînées (SHA-256)</div>
        </div>
        <button className="btn btn-primary" onClick={verify} disabled={loading}>{loading ? 'Vérification…' : 'Vérifier la chaîne'}</button>
      </div>
      {rows && (
        <>
          <div className="grid-3" style={{ marginBottom: 16 }}>
            <div className="card"><div className="page-sub">Documents vérifiés</div><div className="page-title">{docs}</div></div>
            <div className="card"><div className="page-sub">Entrées du journal</div><div className="page-title">{logs}</div></div>
            <div className="card"><div className="page-sub">Ruptures</div><div className="page-title" style={{ color: broken.length ? 'hsl(var(--danger))' : 'hsl(var(--success))' }}>{broken.length}</div></div>
          </div>
          <div className="card">
            {broken.length === 0 ? <div>✓ Aucune altération détectée.</div> : (
              <table className="table"><thead><tr><th>Type</th><th>Élément</th><th>Problème</th></tr></thead>
                <tbody>{broken.map(r => <tr key={r.kind + r.record_id}><td>{r.kind}</td><td>{r.label}</td><td style={{ color: 'hsl(var(--danger))' }}>{r.detail}</td></tr>)}</tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default Integrity;
