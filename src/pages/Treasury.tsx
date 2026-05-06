import React, { useState, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fC } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';
import Loader from '@/components/Loader';
import { useTreasury, type TreasuryAccount } from '@/hooks/useTreasury';

interface Props { user: AppUser; }

const TYPE_LABEL: Record<string, string> = {
  caisse: '💵 Caisse',
  banque: '🏦 Banque',
  mobile_money: '📱 Mobile Money',
  cheque: '📝 Chèque',
};

const MV_LABEL: Record<string, string> = {
  encaissement: '⬆️ Encaissement',
  decaissement: '⬇️ Décaissement',
  virement: '🔄 Virement',
};

const TreasuryPage: React.FC<Props> = ({ user }) => {
  const { accounts, movements, loading, reload } = useTreasury();
  const [accModal, setAccModal] = useState(false);
  const [mvModal, setMvModal] = useState<TreasuryAccount | null>(null);
  const [editAcc, setEditAcc] = useState<TreasuryAccount | null>(null);
  const [tab, setTab] = useState<'accounts' | 'movements'>('accounts');

  const [accForm, setAccForm] = useState({
    name: '', type: 'caisse' as TreasuryAccount['type'], account_number: '',
    bank_name: '', currency: 'XOF', initial_balance: 0, notes: '',
  });
  const [mvForm, setMvForm] = useState({
    movement_type: 'encaissement' as 'encaissement' | 'decaissement' | 'virement',
    amount: 0, movement_date: new Date().toISOString().slice(0, 10),
    destination_account_id: '', payment_method: 'especes',
    reference: '', description: '',
  });

  const canEdit = ['super_admin', 'admin_entreprise', 'assistant'].includes(user.role);

  const totalBalance = useMemo(() => accounts.reduce((s, a) => s + a.current_balance, 0), [accounts]);

  const saveAccount = async () => {
    if (!accForm.name) { toast.error('Nom requis'); return; }
    if (editAcc) {
      const { error } = await supabase.from('treasury_accounts' as any)
        .update({ name: accForm.name, type: accForm.type, account_number: accForm.account_number, bank_name: accForm.bank_name, currency: accForm.currency, notes: accForm.notes })
        .eq('id', editAcc.id);
      if (error) { toast.error(error.message); return; }
      toast.success('Compte mis à jour');
    } else {
      if (!user.company_id) { toast.error('Aucune entreprise'); return; }
      const { error } = await supabase.from('treasury_accounts' as any).insert({ ...accForm, company_id: user.company_id });
      if (error) { toast.error(error.message); return; }
      toast.success('Compte créé ✅');
    }
    setAccModal(false); setEditAcc(null);
    setAccForm({ name: '', type: 'caisse', account_number: '', bank_name: '', currency: 'XOF', initial_balance: 0, notes: '' });
    reload();
  };

  const submitMovement = async () => {
    if (!mvModal) return;
    if (mvForm.amount <= 0) { toast.error('Montant invalide'); return; }
    if (mvForm.movement_type === 'virement' && !mvForm.destination_account_id) {
      toast.error('Compte de destination requis'); return;
    }
    const { error } = await supabase.from('treasury_movements' as any).insert({
      company_id: mvModal.company_id,
      account_id: mvModal.id,
      destination_account_id: mvForm.movement_type === 'virement' ? mvForm.destination_account_id : null,
      movement_type: mvForm.movement_type,
      amount: mvForm.amount,
      movement_date: mvForm.movement_date,
      payment_method: mvForm.payment_method,
      reference: mvForm.reference,
      description: mvForm.description,
      created_by: user.user_id,
    });
    if (error) { toast.error(error.message); return; }
    toast.success('Mouvement enregistré ✅');
    setMvModal(null);
    setMvForm({ movement_type: 'encaissement', amount: 0, movement_date: new Date().toISOString().slice(0, 10), destination_account_id: '', payment_method: 'especes', reference: '', description: '' });
    reload();
  };

  if (loading) return <Loader />;

  return (
    <div className="fade-up">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.6px' }}>Trésorerie</div>
          <div style={{ fontSize: 13, color: 'hsl(var(--text3))', marginTop: 4 }}>
            Solde global : <strong style={{ color: totalBalance >= 0 ? 'hsl(var(--success))' : 'hsl(var(--danger))', fontSize: 16 }}>{fC(totalBalance)}</strong>
            <span style={{ marginLeft: 12 }}>{accounts.length} compte(s) • {movements.length} mouvement(s)</span>
          </div>
        </div>
        {canEdit && <button className="btn btn-primary btn-sm" onClick={() => setAccModal(true)}><Ico n="plus" size={13} /> Nouveau compte</button>}
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 16, borderBottom: '1px solid hsl(var(--border2))' }}>
        <button onClick={() => setTab('accounts')} className="btn btn-ghost btn-sm" style={{ borderBottom: tab === 'accounts' ? '2px solid hsl(var(--primary))' : '2px solid transparent', borderRadius: 0 }}>Comptes</button>
        <button onClick={() => setTab('movements')} className="btn btn-ghost btn-sm" style={{ borderBottom: tab === 'movements' ? '2px solid hsl(var(--primary))' : '2px solid transparent', borderRadius: 0 }}>Mouvements</button>
      </div>

      {tab === 'accounts' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
          {accounts.length === 0 && <div className="g-card" style={{ gridColumn: '1/-1', textAlign: 'center', padding: 40, color: 'hsl(var(--text3))' }}>Aucun compte de trésorerie. Créez-en un pour commencer.</div>}
          {accounts.map(a => (
            <div key={a.id} className="g-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'hsl(var(--text3))', textTransform: 'uppercase', letterSpacing: 0.5 }}>{TYPE_LABEL[a.type]}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{a.name}</div>
                  {a.bank_name && <div style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{a.bank_name}</div>}
                  {a.account_number && <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'hsl(var(--text3))', marginTop: 2 }}>{a.account_number}</div>}
                </div>
                {canEdit && (
                  <button className="icon-btn" onClick={() => { setEditAcc(a); setAccForm({ name: a.name, type: a.type, account_number: a.account_number, bank_name: a.bank_name, currency: a.currency, initial_balance: a.initial_balance, notes: a.notes }); setAccModal(true); }}><Ico n="edit" size={13} /></button>
                )}
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: a.current_balance >= 0 ? 'hsl(var(--success))' : 'hsl(var(--danger))', marginTop: 8 }}>
                {fC(a.current_balance)}
              </div>
              <div style={{ fontSize: 11, color: 'hsl(var(--text3))', marginTop: 2 }}>Solde initial : {fC(a.initial_balance)}</div>
              {canEdit && (
                <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                  <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => { setMvForm(p => ({ ...p, movement_type: 'encaissement' })); setMvModal(a); }}>⬆️ Entrée</button>
                  <button className="btn btn-ghost btn-sm" style={{ flex: 1 }} onClick={() => { setMvForm(p => ({ ...p, movement_type: 'decaissement' })); setMvModal(a); }}>⬇️ Sortie</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'movements' && (
        <div className="g-card"><div className="table-wrap"><table>
          <thead><tr>{['Date', 'Type', 'Compte', 'Montant', 'Mode', 'Référence', 'Description'].map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{movements.length === 0
            ? <tr><td colSpan={7} style={{ textAlign: 'center', padding: 30, color: 'hsl(var(--text3))' }}>Aucun mouvement</td></tr>
            : movements.map(m => {
              const acc = accounts.find(a => a.id === m.account_id);
              const sign = m.movement_type === 'encaissement' ? '+' : m.movement_type === 'decaissement' ? '-' : '';
              const col = m.movement_type === 'encaissement' ? 'hsl(var(--success))' : m.movement_type === 'decaissement' ? 'hsl(var(--danger))' : 'hsl(var(--text2))';
              return (
                <tr key={m.id}>
                  <td style={{ fontSize: 12, color: 'hsl(var(--text2))' }}>{new Date(m.movement_date).toLocaleDateString('fr-FR')}</td>
                  <td>{MV_LABEL[m.movement_type]}</td>
                  <td>{acc?.name || '—'}</td>
                  <td style={{ fontWeight: 700, color: col }}>{sign}{fC(m.amount)}</td>
                  <td style={{ fontSize: 12 }}>{m.payment_method || '—'}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--text3))' }}>{m.reference || '—'}</td>
                  <td style={{ fontSize: 13 }}>{m.description || '—'}</td>
                </tr>
              );
            })}</tbody>
        </table></div></div>
      )}

      {/* Account modal */}
      {accModal && (
        <div className="overlay" onClick={() => { setAccModal(false); setEditAcc(null); }}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{editAcc ? 'Modifier le compte' : 'Nouveau compte de trésorerie'}</div>
              <button className="icon-btn" onClick={() => { setAccModal(false); setEditAcc(null); }}><Ico n="x" size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Nom *</label><input className="form-input" value={accForm.name} onChange={e => setAccForm(p => ({ ...p, name: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Type</label>
                <select className="form-select" value={accForm.type} onChange={e => setAccForm(p => ({ ...p, type: e.target.value as TreasuryAccount['type'] }))}>
                  <option value="caisse">💵 Caisse</option>
                  <option value="banque">🏦 Banque</option>
                  <option value="mobile_money">📱 Mobile Money</option>
                  <option value="cheque">📝 Chèque</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Banque / Opérateur</label><input className="form-input" placeholder="Ecobank, Orange Money..." value={accForm.bank_name} onChange={e => setAccForm(p => ({ ...p, bank_name: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">N° de compte</label><input className="form-input" value={accForm.account_number} onChange={e => setAccForm(p => ({ ...p, account_number: e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Devise</label>
                <select className="form-select" value={accForm.currency} onChange={e => setAccForm(p => ({ ...p, currency: e.target.value }))}>
                  {['XOF', 'EUR', 'USD', 'XAF'].map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Solde initial</label><input className="form-input" type="number" disabled={!!editAcc} value={accForm.initial_balance} onChange={e => setAccForm(p => ({ ...p, initial_balance: +e.target.value }))} /></div>
            </div>
            <div className="form-group"><label className="form-label">Notes</label><textarea className="form-input" rows={2} value={accForm.notes} onChange={e => setAccForm(p => ({ ...p, notes: e.target.value }))} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => { setAccModal(false); setEditAcc(null); }}>Annuler</button>
              <button className="btn btn-primary" onClick={saveAccount}><Ico n="check" size={13} /> {editAcc ? 'Mettre à jour' : 'Créer'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Movement modal */}
      {mvModal && (
        <div className="overlay" onClick={() => setMvModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div className="modal-title">Mouvement : {mvModal.name}</div>
              <button className="icon-btn" onClick={() => setMvModal(null)}><Ico n="x" size={16} /></button>
            </div>
            <p style={{ fontSize: 13, color: 'hsl(var(--text2))' }}>Solde actuel : <strong>{fC(mvModal.current_balance)}</strong></p>
            <div className="form-group"><label className="form-label">Type de mouvement</label>
              <select className="form-select" value={mvForm.movement_type} onChange={e => setMvForm(p => ({ ...p, movement_type: e.target.value as 'encaissement' | 'decaissement' | 'virement' }))}>
                <option value="encaissement">⬆️ Encaissement</option>
                <option value="decaissement">⬇️ Décaissement</option>
                <option value="virement">🔄 Virement vers un autre compte</option>
              </select>
            </div>
            {mvForm.movement_type === 'virement' && (
              <div className="form-group"><label className="form-label">Compte de destination</label>
                <select className="form-select" value={mvForm.destination_account_id} onChange={e => setMvForm(p => ({ ...p, destination_account_id: e.target.value }))}>
                  <option value="">— Sélectionner —</option>
                  {accounts.filter(a => a.id !== mvModal.id).map(a => <option key={a.id} value={a.id}>{a.name} ({TYPE_LABEL[a.type]})</option>)}
                </select>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Montant *</label><input className="form-input" type="number" min={0} value={mvForm.amount} onChange={e => setMvForm(p => ({ ...p, amount: +e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Date</label><input className="form-input" type="date" value={mvForm.movement_date} onChange={e => setMvForm(p => ({ ...p, movement_date: e.target.value }))} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group"><label className="form-label">Mode de paiement</label>
                <select className="form-select" value={mvForm.payment_method} onChange={e => setMvForm(p => ({ ...p, payment_method: e.target.value }))}>
                  {['especes', 'virement', 'cheque', 'carte', 'mobile_money', 'autre'].map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Référence</label><input className="form-input" placeholder="N° chèque, transaction..." value={mvForm.reference} onChange={e => setMvForm(p => ({ ...p, reference: e.target.value }))} /></div>
            </div>
            <div className="form-group"><label className="form-label">Description</label><textarea className="form-input" rows={2} value={mvForm.description} onChange={e => setMvForm(p => ({ ...p, description: e.target.value }))} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setMvModal(null)}>Annuler</button>
              <button className="btn btn-primary" onClick={submitMovement}><Ico n="check" size={13} /> Enregistrer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TreasuryPage;