import React, { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fC, fD } from "@/lib/formatters";
import { toast } from "@/lib/toast";
import Loader from "@/components/Loader";
import Toasts from "@/components/Toasts";
import SignaturePad from "@/components/SignaturePad";
import Ico from "@/components/Ico";

const SUPABASE_URL = "https://putlyqmxgmefnaenqfiw.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB1dGx5cW14Z21lZm5hZW5xZml3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI3NDgwMDMsImV4cCI6MjA4ODMyNDAwM30.ESWCwppZuaykO9IMHLB5kwz7pCdE8gHmiOTFzGKo7Tc";

async function call(token: string, action: string, extra: Record<string, unknown> = {}) {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/portal-auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${ANON}` },
    body: JSON.stringify({ token, action, ...extra }),
  });
  return r.json();
}

interface PortalSession {
  client: { id: string; raison_sociale: string; email?: string };
  company: { name: string; logo_url?: string };
  email: string;
}

interface PortalDoc { id: string; number: string; type: string; status: string; total: number; issue_date: string; payment_status?: string }
interface PortalIntervention { id: string; title: string; type?: string | null; status: string; scheduled_at: string | null; description?: string | null }
interface PortalMessage { id: string; sender: string; subject: string | null; body: string; created_at: string }

const ClientPortal: React.FC = () => {
  const [token, setToken] = useState<string>("");
  const [session, setSession] = useState<PortalSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"home" | "documents" | "interventions" | "messages" | "request">("home");
  const [docs, setDocs] = useState<PortalDoc[]>([]);
  const [ints, setInts] = useState<PortalIntervention[]>([]);
  const [messages, setMessages] = useState<PortalMessage[]>([]);
  const [newMsg, setNewMsg] = useState({ subject: "", body: "" });
  const [newReq, setNewReq] = useState({ title: "", description: "", priority: "normale" });
  const [signDoc, setSignDoc] = useState<PortalDoc | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("token") || localStorage.getItem("gtp_portal_token") || "";
    if (t) {
      setToken(t);
      localStorage.setItem("gtp_portal_token", t);
      call(t, "session").then(res => {
        if (res.error) { toast.error(res.error); localStorage.removeItem("gtp_portal_token"); }
        else setSession(res);
        setLoading(false);
      });
    } else { setLoading(false); }
  }, []);

  const loadTab = useCallback(async () => {
    if (!token || !session) return;
    if (tab === "documents") { const r = await call(token, "documents"); setDocs(r.items || []); }
    if (tab === "interventions") { const r = await call(token, "interventions"); setInts(r.items || []); }
    if (tab === "messages") { const r = await call(token, "messages"); setMessages(r.items || []); }
  }, [tab, token, session]);

  useEffect(() => { loadTab(); }, [loadTab]);

  if (loading) return <div className="flex items-center justify-center h-dvh"><Loader /></div>;

  if (!session) {
    return (
      <>
        <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 20, background: "linear-gradient(135deg, hsl(var(--primary) / .08), hsl(var(--bg)))" }}>
          <div className="g-card" style={{ maxWidth: 440, width: "100%", padding: 28 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>Portail client</h1>
            <p style={{ color: "hsl(var(--text3))", fontSize: 13, marginBottom: 20 }}>
              Saisissez le lien d'accès qui vous a été communiqué par votre prestataire (ou collez le token).
            </p>
            <input
              className="form-input"
              placeholder="Token d'accès…"
              value={token}
              onChange={e => setToken(e.target.value)}
            />
            <button
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 14 }}
              onClick={async () => {
                if (!token) return;
                setLoading(true);
                const r = await call(token, "session");
                if (r.error) { toast.error(r.error); setLoading(false); return; }
                localStorage.setItem("gtp_portal_token", token);
                setSession(r); setLoading(false);
              }}
            >Se connecter</button>
          </div>
        </div>
        <Toasts />
      </>
    );
  }

  const tabs: Array<{ id: typeof tab; label: string; icon: string }> = [
    { id: "home", label: "Accueil", icon: "dashboard" },
    { id: "documents", label: "Devis & Factures", icon: "documents" },
    { id: "interventions", label: "Interventions", icon: "interventions" },
    { id: "messages", label: "Messagerie", icon: "messages" },
    { id: "request", label: "Nouvelle demande", icon: "plus" },
  ];

  return (
    <>
      <div style={{ minHeight: "100dvh", background: "hsl(var(--bg))" }}>
        <header style={{ padding: "16px 24px", borderBottom: "1px solid hsl(var(--border))", display: "flex", alignItems: "center", justifyContent: "space-between", background: "hsl(var(--card))" }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{session.company?.name || "Portail client"}</div>
            <div style={{ fontSize: 12, color: "hsl(var(--text3))" }}>Bienvenue {session.client?.raison_sociale}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => { localStorage.removeItem("gtp_portal_token"); setSession(null); setToken(""); }}>
            <Ico n="logout" size={13} /> Quitter
          </button>
        </header>

        <nav style={{ display: "flex", gap: 4, padding: "12px 24px", borderBottom: "1px solid hsl(var(--border))", overflowX: "auto" }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={tab === t.id ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
              style={{ whiteSpace: "nowrap" }}>
              <Ico n={t.icon} size={13} /> {t.label}
            </button>
          ))}
        </nav>

        <main style={{ padding: 24, maxWidth: 1100, margin: "0 auto" }}>
          {tab === "home" && (
            <div className="g-card" style={{ padding: 24 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Bienvenue 👋</h2>
              <p style={{ color: "hsl(var(--text2))", fontSize: 14 }}>
                Vous pouvez consulter vos devis et factures, suivre vos interventions, échanger avec votre prestataire et soumettre une nouvelle demande à tout moment.
              </p>
            </div>
          )}

          {tab === "documents" && (
            <div className="g-card"><div className="table-wrap"><table>
              <thead><tr>{["N°", "Type", "Date", "Statut", "Total TTC", "Actions"].map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {docs.map(d => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 500 }}>{d.number}</td>
                    <td><span className="tag">{d.type}</span></td>
                    <td>{fD(d.issue_date)}</td>
                    <td><span className="tag">{d.status}</span></td>
                    <td>{fC(d.total)}</td>
                    <td>
                      {d.type === "devis" && d.status === "envoye" && (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button className="btn btn-primary btn-sm" onClick={() => setSignDoc(d)}>✍️ Signer & Accepter</button>
                          <button className="btn btn-ghost btn-sm" onClick={async () => {
                            if (!confirm("Refuser ce devis ?")) return;
                            const r = await call(token, "refuse_document", { document_id: d.id });
                            if (r.ok) { toast.success("Devis refusé"); loadTab(); }
                          }}>Refuser</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {docs.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "hsl(var(--text3))", padding: 24 }}>Aucun document</td></tr>}
              </tbody>
            </table></div></div>
          )}

          {tab === "interventions" && (
            <div className="g-card"><div className="table-wrap"><table>
              <thead><tr>{["Titre", "Type", "Date prévue", "Statut"].map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {ints.map(i => (
                  <tr key={i.id}>
                    <td style={{ fontWeight: 500 }}>{i.title}</td>
                    <td>{i.type}</td>
                    <td>{i.scheduled_at ? fD(i.scheduled_at) : "—"}</td>
                    <td><span className="tag">{i.status}</span></td>
                  </tr>
                ))}
                {ints.length === 0 && <tr><td colSpan={4} style={{ textAlign: "center", color: "hsl(var(--text3))", padding: 24 }}>Aucune intervention</td></tr>}
              </tbody>
            </table></div></div>
          )}

          {tab === "messages" && (
            <div style={{ display: "grid", gap: 16 }}>
              <div className="g-card" style={{ padding: 16, maxHeight: 420, overflowY: "auto" }}>
                {messages.length === 0 && <div style={{ color: "hsl(var(--text3))", textAlign: "center", padding: 24 }}>Démarrez la conversation 👇</div>}
                {messages.map(m => (
                  <div key={m.id} style={{ display: "flex", justifyContent: m.sender === "client" ? "flex-end" : "flex-start", marginBottom: 8 }}>
                    <div style={{ maxWidth: "75%", padding: "8px 12px", borderRadius: 12, background: m.sender === "client" ? "hsl(var(--primary) / .15)" : "hsl(var(--card2))" }}>
                      {m.subject && <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4 }}>{m.subject}</div>}
                      <div style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{m.body}</div>
                      <div style={{ fontSize: 10, color: "hsl(var(--text3))", marginTop: 4 }}>{fD(m.created_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="g-card" style={{ padding: 16 }}>
                <input className="form-input" placeholder="Sujet (optionnel)" value={newMsg.subject} onChange={e => setNewMsg(p => ({ ...p, subject: e.target.value }))} style={{ marginBottom: 8 }} />
                <textarea className="form-input" rows={3} placeholder="Votre message…" value={newMsg.body} onChange={e => setNewMsg(p => ({ ...p, body: e.target.value }))} />
                <button className="btn btn-primary" style={{ marginTop: 10 }} onClick={async () => {
                  if (!newMsg.body.trim()) return;
                  const r = await call(token, "send_message", newMsg);
                  if (r.ok) { toast.success("Message envoyé"); setNewMsg({ subject: "", body: "" }); loadTab(); }
                }}>Envoyer</button>
              </div>
            </div>
          )}

          {tab === "request" && (
            <div className="g-card" style={{ padding: 24, maxWidth: 600 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 16 }}>Soumettre une demande</h2>
              <div className="form-group"><label className="form-label">Titre *</label>
                <input className="form-input" value={newReq.title} onChange={e => setNewReq(p => ({ ...p, title: e.target.value }))} />
              </div>
              <div className="form-group"><label className="form-label">Description</label>
                <textarea className="form-input" rows={4} value={newReq.description} onChange={e => setNewReq(p => ({ ...p, description: e.target.value }))} />
              </div>
              <div className="form-group"><label className="form-label">Priorité</label>
                <select className="form-select" value={newReq.priority} onChange={e => setNewReq(p => ({ ...p, priority: e.target.value }))}>
                  {["basse", "normale", "haute", "urgente"].map(p => <option key={p}>{p}</option>)}
                </select>
              </div>
              <button className="btn btn-primary" onClick={async () => {
                if (!newReq.title.trim()) { toast.error("Titre requis"); return; }
                const r = await call(token, "create_request", newReq);
                if (r.ok) { toast.success("Demande envoyée ✅"); setNewReq({ title: "", description: "", priority: "normale" }); setTab("home"); }
              }}>Envoyer la demande</button>
            </div>
          )}
        </main>

        {signDoc && (
          <div className="overlay" onClick={() => { setSignDoc(null); setSignature(null); }}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <div className="modal-header">
                <div className="modal-title">Signer le devis {signDoc.number}</div>
                <button className="icon-btn" onClick={() => { setSignDoc(null); setSignature(null); }}><Ico n="x" size={16} /></button>
              </div>
              <p style={{ fontSize: 13, color: "hsl(var(--text2))", marginBottom: 12 }}>
                En signant ci-dessous, vous acceptez le devis pour un total de <strong>{fC(signDoc.total)} TTC</strong>. Votre signature, IP et date seront enregistrées comme preuve.
              </p>
              <SignaturePad onChange={setSignature} />
              <div className="modal-footer">
                <button className="btn btn-ghost" onClick={() => { setSignDoc(null); setSignature(null); }}>Annuler</button>
                <button className="btn btn-primary" disabled={!signature} onClick={async () => {
                  const r = await call(token, "accept_document", {
                    document_id: signDoc.id,
                    signature_data: signature,
                    signer_name: session.client?.raison_sociale,
                  });
                  if (r.ok) { toast.success("Devis accepté et signé ✅"); setSignDoc(null); setSignature(null); loadTab(); }
                  else toast.error(r.error || "Erreur");
                }}>Confirmer & Signer</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <Toasts />
    </>
  );
};

export default ClientPortal;