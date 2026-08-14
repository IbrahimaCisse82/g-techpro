import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { fDT } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';

type ConversationRow = Tables<'conversations'>;
type MessageRow = Tables<'messages'> & {
  profiles?: { first_name: string; last_name: string } | null;
};

const MessagesPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const ME = user.user_id;
  const [convs, setConvs] = useState<ConversationRow[]>([]);
  const [sel, setSel] = useState<ConversationRow | null>(null);
  const [msgs, setMsgs] = useState<MessageRow[]>([]);
  const [newMsg, setNewMsg] = useState('');
  const [lastMsgs, setLastMsgs] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [createModal, setCreateModal] = useState(false);
  const [newConvName, setNewConvName] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const msgEndRef = useRef<HTMLDivElement>(null);

  const loadConvs = useCallback(async () => {
    const { data } = await supabase.from('conversations').select('*').order('created_at', { ascending: false });
    const conversations = (data || []) as ConversationRow[];
    setConvs(conversations);
    if (!sel && conversations.length > 0) setSel(conversations[0]);
    conversations.forEach(async c => {
      const { data: msgs } = await supabase.from('messages').select('content').eq('conversation_id', c.id).order('created_at', { ascending: false }).limit(1);
      if (msgs?.[0]) setLastMsgs(p => ({ ...p, [c.id]: msgs[0].content.slice(0, 42) }));
    });
  }, [sel]);

  useEffect(() => { loadConvs(); }, [loadConvs]);

  useEffect(() => {
    const channel = supabase
      .channel('messages-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const newMessage = payload.new as MessageRow;
        if (sel && newMessage.conversation_id === sel.id) {
          setMsgs(p => [...p, newMessage]);
          setTimeout(() => msgEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
        }
        setLastMsgs(p => ({ ...p, [newMessage.conversation_id]: (newMessage.content || '').slice(0, 42) }));
        // Show notification for messages from others
        if (newMessage.sender_id !== ME) {
          toast.info('💬 Nouveau message');
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [sel, ME]);

  useEffect(() => {
    if (!sel) return;
    const loadMsgs = async () => {
      const { data } = await supabase.from('messages')
        .select('*')
        .eq('conversation_id', sel.id)
        .order('created_at', { ascending: true });
      setMsgs((data as unknown as MessageRow[]) || []);
      setTimeout(() => msgEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    };
    loadMsgs();
  }, [sel]);

  const send = async () => {
    if ((!newMsg.trim() && attachments.length === 0) || !sel) return;

    let content = newMsg.trim();

    // Handle file attachments
    if (attachments.length > 0) {
      setUploading(true);
      const fileLinks: string[] = [];
      for (const file of attachments) {
        const ext = file.name.split('.').pop();
        const path = `messages/${sel.id}/${Date.now()}_${file.name}`;
        const { error } = await supabase.storage.from('attachments').upload(path, file);
        if (!error) {
          const { data: urlData } = supabase.storage.from('attachments').getPublicUrl(path);
          fileLinks.push(`📎 [${file.name}](${urlData.publicUrl})`);
        }
      }
      if (fileLinks.length > 0) {
        content = content ? `${content}\n\n${fileLinks.join('\n')}` : fileLinks.join('\n');
      }
      setUploading(false);
      setAttachments([]);
    }

    if (!content) return;

    const { error } = await supabase.from('messages').insert({
      conversation_id: sel.id, sender_id: ME, content
    });
    if (error) { toast.error('Erreur envoi'); return; }
    setNewMsg('');
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      if (files.some(f => f.size > 10 * 1024 * 1024)) {
        toast.error('Fichier trop volumineux (max 10 Mo)');
        return;
      }
      setAttachments(p => [...p, ...files].slice(0, 5));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (i: number) => setAttachments(p => p.filter((_, idx) => idx !== i));

  const createConv = async () => {
    if (!newConvName.trim()) { toast.error('Nom requis'); return; }
    if (!user.company_id) { toast.error('Aucune entreprise associée'); return; }
    const { data, error } = await supabase.from('conversations').insert({ name: newConvName.trim(), company_id: user.company_id }).select().single();
    if (error) { toast.error('Erreur: ' + error.message); return; }
    toast.success('Conversation créée');
    setCreateModal(false);
    setNewConvName('');
    await loadConvs();
    if (data) setSel(data);
  };

  const deleteConv = async (c: ConversationRow) => {
    if (!confirm(`Supprimer "${c.name}" ?`)) return;
    await supabase.from('messages').delete().eq('conversation_id', c.id);
    await supabase.from('conversations').delete().eq('id', c.id);
    if (sel?.id === c.id) setSel(null);
    toast.success('Conversation supprimée');
    loadConvs();
  };

  const filteredConvs = convs.filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()));

  // Parse content for attachments
  const renderContent = (content: string) => {
    const parts = content.split(/(📎 \[.*?\]\(.*?\))/g);
    return parts.map((part, i) => {
      const match = part.match(/📎 \[(.*?)\]\((.*?)\)/);
      if (match) {
        const [, name, url] = match;
        const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(name);
        return (
          <div key={i} style={{ marginTop: 6 }}>
            {isImage ? (
              <a href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'block' }}>
                <img src={url} alt={name} style={{ maxWidth: 200, maxHeight: 150, borderRadius: 8, marginTop: 4 }} />
                <div style={{ fontSize: 10, opacity: 0.7, marginTop: 2 }}>📎 {name}</div>
              </a>
            ) : (
              <a href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', background: 'rgba(255,255,255,.08)', borderRadius: 6, fontSize: 12, textDecoration: 'none', color: 'inherit' }}>
                📎 {name}
              </a>
            )}
          </div>
        );
      }
      return part ? <span key={i}>{part}</span> : null;
    });
  };

  return (
    <div className="fade-up" style={{ display: 'flex', gap: 14, height: 'calc(100vh - 108px)' }}>
      <div className="msg-sidebar">
        <div style={{ padding: '10px 14px', borderBottom: '1px solid hsl(var(--border))', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>Conversations</div>
          <button className="icon-btn" title="Nouvelle conversation" onClick={() => setCreateModal(true)}><Ico n="plus" size={14} /></button>
        </div>
        <div style={{ padding: '6px 10px', borderBottom: '1px solid hsl(var(--border))' }}>
          <input placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)}
            style={{ width: '100%', padding: '6px 10px', background: 'hsl(var(--surface2))', border: '1px solid hsl(var(--border2))', borderRadius: 6, color: 'hsl(var(--text))', fontFamily: "'Inter',sans-serif", fontSize: 12, outline: 'none' }} />
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filteredConvs.map(c => (
            <div key={c.id} className={`msg-conv${sel?.id === c.id ? ' active' : ''}`} style={{ position: 'relative' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, cursor: 'pointer' }} onClick={() => setSel(c)}>
                <div className="msg-conv-ava">{c.name[0]}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="msg-conv-name">{c.name}</div>
                  <div className="msg-conv-preview">{lastMsgs[c.id] || 'Démarrer la conversation'}...</div>
                </div>
              </div>
              <button className="icon-btn" style={{ padding: 3, opacity: 0.5 }} title="Supprimer" onClick={e => { e.stopPropagation(); deleteConv(c); }}><Ico n="x" size={11} /></button>
            </div>
          ))}
          {filteredConvs.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 12 }}>Aucune conversation</div>}
        </div>
      </div>
      <div className="g-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
        {sel ? <>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid hsl(var(--border))', fontWeight: 600, fontSize: 14, flexShrink: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{sel.name}</span>
            <span style={{ fontSize: 11, color: 'hsl(var(--text3))' }}>{msgs.length} messages</span>
          </div>
          <div className="msg-body">
            {msgs.length === 0 && <div style={{ textAlign: 'center', color: 'hsl(var(--text3))', fontSize: 13, padding: 40 }}>💬 Commencez la conversation !</div>}
            {msgs.map(msg => (
              <div key={msg.id} className={`msg-bubble ${msg.sender_id === ME ? 'me' : 'other'}`}>
                <div>{renderContent(msg.content)}</div>
                <div className="msg-bubble-meta">{fDT(msg.created_at)}</div>
              </div>
            ))}
            <div ref={msgEndRef} />
          </div>

          {/* Attachments preview */}
          {attachments.length > 0 && (
            <div style={{ padding: '6px 14px', borderTop: '1px solid hsl(var(--border))', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {attachments.map((f, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 8px', background: 'hsl(var(--surface2))', borderRadius: 6, fontSize: 11 }}>
                  📎 {f.name.length > 20 ? f.name.slice(0, 18) + '...' : f.name}
                  <button className="icon-btn" style={{ padding: 2 }} onClick={() => removeAttachment(i)}><Ico n="x" size={10} /></button>
                </div>
              ))}
            </div>
          )}

          <div className="msg-input-bar">
            <input type="file" ref={fileInputRef} style={{ display: 'none' }} multiple onChange={handleFileSelect} accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" />
            <button className="icon-btn" title="Joindre un fichier" onClick={() => fileInputRef.current?.click()} style={{ padding: 6 }}>
              <Ico n="link" size={15} />
            </button>
            <input className="msg-input" placeholder="Votre message..." value={newMsg} onChange={e => setNewMsg(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()} />
            <button className="btn btn-primary btn-sm" onClick={send} disabled={(!newMsg.trim() && attachments.length === 0) || uploading}>
              {uploading ? '⏳' : 'Envoyer'}
            </button>
          </div>
        </> : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, color: 'hsl(var(--text3))', fontSize: 13 }}>Sélectionnez ou créez une conversation</div>}
      </div>

      {createModal && (
        <div className="overlay" onClick={() => setCreateModal(false)}>
          <div className="modal" style={{ maxWidth: 400 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Nouvelle conversation</div>
              <button className="icon-btn" onClick={() => setCreateModal(false)}><Ico n="x" size={16} /></button>
            </div>
            <div className="form-group"><label className="form-label">Nom de la conversation *</label><input className="form-input" placeholder="Ex: Équipe technique, Client Dupont..." value={newConvName} onChange={e => setNewConvName(e.target.value)} onKeyDown={e => e.key === 'Enter' && createConv()} /></div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setCreateModal(false)}>Annuler</button>
              <button className="btn btn-primary" onClick={createConv}><Ico n="plus" size={13} /> Créer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default MessagesPage;
