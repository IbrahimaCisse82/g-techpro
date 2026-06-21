// Portail client public — valide un token, expose les données du client (documents, interventions, messages, requests)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

async function validateToken(token: string) {
  const { data, error } = await sb
    .from("client_portal_access")
    .select("*, clients(*), companies(name, logo_url)")
    .eq("token", token)
    .eq("revoked", false)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error || !data) return null;
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const body = await req.json();
    const { action, token } = body;
    if (!token) return json({ error: "Token requis" }, 401);
    const access = await validateToken(token);
    if (!access) return json({ error: "Lien invalide ou expiré" }, 401);

    const clientId = access.client_id;
    const companyId = access.company_id;

    // marquer la connexion
    await sb.from("client_portal_access").update({ last_login_at: new Date().toISOString() }).eq("id", access.id);

    switch (action) {
      case "session": {
        return json({
          client: access.clients,
          company: access.companies,
          email: access.email,
        });
      }
      case "documents": {
        const { data } = await sb
          .from("documents")
          .select("id, number, type, status, payment_status, total, subtotal, tax_amount, issue_date, due_date")
          .eq("client_id", clientId)
          .order("issue_date", { ascending: false });
        return json({ items: data || [] });
      }
      case "interventions": {
        const { data } = await sb
          .from("interventions")
          .select("id, title, status, scheduled_at, type, description")
          .eq("client_id", clientId)
          .order("scheduled_at", { ascending: false });
        return json({ items: data || [] });
      }
      case "messages": {
        const { data } = await sb
          .from("portal_messages")
          .select("*")
          .eq("client_id", clientId)
          .order("created_at", { ascending: true });
        return json({ items: data || [] });
      }
      case "send_message": {
        const { subject, body: msgBody } = body;
        if (!msgBody) return json({ error: "Message requis" }, 400);
        await sb.from("portal_messages").insert({
          company_id: companyId,
          client_id: clientId,
          sender: "client",
          subject: subject || null,
          body: msgBody,
        });
        await sb.from("notifications").insert({
          company_id: companyId,
          title: "💬 Nouveau message client (portail)",
          message: `${access.clients?.raison_sociale || "Client"} : ${msgBody.slice(0, 80)}`,
          type: "message",
          link: "/clients",
        });
        return json({ ok: true });
      }
      case "create_request": {
        const { title, description, priority } = body;
        if (!title) return json({ error: "Titre requis" }, 400);
        const { data } = await sb.from("portal_requests").insert({
          company_id: companyId, client_id: clientId,
          title, description: description || null, priority: priority || "normale",
        }).select().single();
        await sb.from("notifications").insert({
          company_id: companyId,
          title: "🆕 Nouvelle demande client (portail)",
          message: `${access.clients?.raison_sociale || "Client"} : ${title}`,
          type: "intervention",
          link: "/demandes",
        });
        return json({ ok: true, request: data });
      }
      case "accept_document":
      case "refuse_document": {
        const { document_id, signature_data, signer_name } = body;
        if (!document_id) return json({ error: "document_id requis" }, 400);
        const newStatus = action === "accept_document" ? "accepte" : "refuse";
        // vérifier que le document appartient au client
        const { data: doc } = await sb.from("documents").select("id, client_id, company_id, type").eq("id", document_id).maybeSingle();
        if (!doc || doc.client_id !== clientId) return json({ error: "Document introuvable" }, 404);
        await sb.from("documents").update({ status: newStatus }).eq("id", document_id);
        if (action === "accept_document" && signature_data) {
          await sb.from("signatures").insert({
            company_id: companyId,
            document_id,
            signer_name: signer_name || access.clients?.raison_sociale || "Client",
            signer_email: access.email,
            signature_data,
            ip_address: req.headers.get("x-forwarded-for") || null,
            user_agent: req.headers.get("user-agent") || null,
          });
        }
        return json({ ok: true });
      }
      default:
        return json({ error: "Action inconnue" }, 400);
    }
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}