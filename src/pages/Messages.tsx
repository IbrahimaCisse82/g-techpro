import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { AppUser } from '@/hooks/useAuth';
import { fDT } from '@/lib/formatters';
import Ico from '@/components/Ico';

const MessagesPage: React.FC<{ user: AppUser }> = ({ user }) => {
  const ME = user.user_id;
  const [convs, setConvs] = useState<any[]>([]);
  const [sel, setSel] = useState<any | null>(null);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [newMsg, setNewMsg] = useState('');
  const [lastMsgs, setLastMsgs] = useState<Record<string, string>>({});
  const msgEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.from('conversations').select('*').order('created_at', { ascending: false }).then(({ data }) => {
      setConvs(data || []);
      if (data && data.length > 0) setSel(data[0]);
      // Get last message preview for each conversation
      data?.forEach(async c => {
        const { data: msgs } = await supabase.from('messages').select('content').eq('conversation_id', c.id).order('created_at', { ascending: false }).limit(1);
        if (msgs?.[0]) setLastMsgs(p => ({ ...p, [c.id]: msgs[0].content.slice(0, 42) }));
      });
    });
  }, []);

  useEffect(() => {
    if (!sel) return;
    const loadMsgs = async () => {
      const { data } = await supabase.from('messages')
        .select('*, profiles!messages_sender_id_fkey(first_name, last_name)')
        .eq('conversation_id', sel.id)
        .order('created_at', { ascending: true });
      setMsgs(data || []);
      setTimeout(() => msgEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    };
    loadMsgs();
  }, [sel]);

  const send = async () => {
    if (!newMsg.trim() || !sel) return;
    const { data } = await supabase.from('messages').insert({
      conversation_id: sel.id, sender_id: ME, content: newMsg
    }).select('*, profiles!messages_sender_id_fkey(first_name, last_name)').single();
    if (data) {
      setMsgs(p => [...p, data]);
      setLastMsgs(p => ({ ...p, [sel.id]: newMsg.slice(0, 42) }));
    }
    setNewMsg('');
    setTimeout(() => msgEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  return (
    <div className="fade-up" style={{ display: 'flex', gap: 14, height: 'calc(100vh - 108px)' }}>
      <div className="msg-sidebar">
        <div style={{ padding: '12px 14px', borderBottom: '1px solid hsl(var(--border))', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>Conversations</div>
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {convs.map(c => (
            <div key={c.id} className={`msg-conv${sel?.id === c.id ? ' active' : ''}`} onClick={() => setSel(c)}>
              <div className="msg-conv-ava">{c.name[0]}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="msg-conv-name">{c.name}</div>
                <div className="msg-conv-preview">{lastMsgs[c.id] || 'Démarrer la conversation'}...</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="g-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
        {sel ? <>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid hsl(var(--border))', fontWeight: 600, fontSize: 14, flexShrink: 0 }}>{sel.name}</div>
          <div className="msg-body">
            {msgs.map(msg => (
              <div key={msg.id} className={`msg-bubble ${msg.sender_id === ME ? 'me' : 'other'}`}>
                <div>{msg.content}</div>
                <div className="msg-bubble-meta">{msg.profiles?.first_name} {msg.profiles?.last_name} · {fDT(msg.created_at)}</div>
              </div>
            ))}
            <div ref={msgEndRef} />
          </div>
          <div className="msg-input-bar">
            <input className="msg-input" placeholder="Votre message..." value={newMsg} onChange={e => setNewMsg(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} />
            <button className="btn btn-primary btn-sm" onClick={send}>Envoyer</button>
          </div>
        </> : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, color: 'hsl(var(--text3))', fontSize: 13 }}>Sélectionnez une conversation</div>}
      </div>
    </div>
  );
};
export default MessagesPage;
