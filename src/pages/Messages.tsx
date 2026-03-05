import React, { useState, useEffect, useRef } from 'react';
import { MOCK, type User } from '@/data/mock';
import { fDT, fAgo } from '@/lib/formatters';
import { toast } from '@/lib/toast';
import Ico from '@/components/Ico';

const MessagesPage: React.FC<{ user: User }> = ({ user }) => {
  const CID = user.company_id;
  const ME = user.id;
  const [convs] = useState(() => MOCK.conversations.filter(c => c.company_id === CID));
  const [sel, setSel] = useState(convs[0] || null);
  const [msgs, setMsgs] = useState<typeof MOCK.messages>([]);
  const [newMsg, setNewMsg] = useState('');
  const msgEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sel) { setMsgs(MOCK.messages.filter(m => m.conversation_id === sel.id)); setTimeout(() => msgEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100); }
  }, [sel]);

  const send = () => {
    if (!newMsg.trim() || !sel) return;
    const mockMsg = { id: 'msg_' + Date.now(), conversation_id: sel.id, sender_id: ME, content: newMsg, created_at: new Date().toISOString(), users: { first_name: user.first_name, last_name: user.last_name } };
    MOCK.messages.push(mockMsg);
    setMsgs(p => [...p, mockMsg]); setNewMsg('');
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
                <div className="msg-conv-preview">{MOCK.messages.filter(m => m.conversation_id === c.id).slice(-1)[0]?.content.slice(0, 42) || 'Démarrer la conversation'}...</div>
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
                <div className="msg-bubble-meta">{msg.users?.first_name} {msg.users?.last_name} · {fDT(msg.created_at)}</div>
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
