// Dispatch des notifications non encore envoyées en Web Push (appelé par pg_cron)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import webpush from "https://esm.sh/web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface NotifRow {
  id: string;
  user_id: string | null;
  company_id: string | null;
  title: string | null;
  body: string | null;
  message: string | null;
  link: string | null;
  type: string | null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const startedAt = new Date();
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const logRun = async (status: "success" | "failure", payload: Record<string, unknown>, errorMessage?: string) => {
    const finishedAt = new Date();
    await supabase.from("cron_run_logs").insert({
      job_name: "push-dispatch",
      status,
      started_at: startedAt.toISOString(),
      finished_at: finishedAt.toISOString(),
      duration_ms: finishedAt.getTime() - startedAt.getTime(),
      http_status: status === "success" ? 200 : 500,
      error_message: errorMessage ?? null,
      payload,
    });
  };

  try {
    webpush.setVapidDetails(
      Deno.env.get("VAPID_SUBJECT") || "mailto:admin@gtechpro.app",
      Deno.env.get("VAPID_PUBLIC_KEY")!,
      Deno.env.get("VAPID_PRIVATE_KEY")!,
    );

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: notifs, error } = await supabase
      .from("notifications")
      .select("id, user_id, company_id, title, body, message, link, type")
      .is("push_sent_at", null)
      .gte("created_at", since)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error) throw error;

    let sent = 0;
    let failed = 0;

    for (const n of (notifs || []) as NotifRow[]) {
      let q = supabase.from("push_subscriptions").select("endpoint, keys_p256dh, keys_auth");
      if (n.user_id) q = q.eq("user_id", n.user_id);
      else if (n.company_id) q = q.eq("company_id", n.company_id);
      else { await supabase.from("notifications").update({ push_sent_at: new Date().toISOString() }).eq("id", n.id); continue; }

      const { data: subs } = await q;
      for (const s of subs || []) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.keys_p256dh, auth: s.keys_auth } },
            JSON.stringify({
              title: n.title || "G-TechPro",
              body: n.body || n.message || "",
              url: n.link || "/",
              tag: n.type || "notification",
            }),
          );
          sent++;
        } catch (e) {
          failed++;
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) {
            await supabase.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
          }
        }
      }
      await supabase.from("notifications").update({ push_sent_at: new Date().toISOString() }).eq("id", n.id);
    }

    await logRun("success", { processed: notifs?.length || 0, sent, failed });
    return new Response(JSON.stringify({ ok: true, processed: notifs?.length || 0, sent, failed }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    await logRun("failure", {}, String(e));
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
