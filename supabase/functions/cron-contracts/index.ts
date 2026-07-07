// Cron edge function — exécute process_due_contracts (à appeler quotidiennement)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const startedAt = new Date();
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const logRun = async (
    status: "success" | "failure",
    payload: Record<string, unknown>,
    errorMessage?: string,
    httpStatus?: number,
  ) => {
    const finishedAt = new Date();
    await supabase.from("cron_run_logs").insert({
      job_name: "cron-contracts",
      status,
      started_at: startedAt.toISOString(),
      finished_at: finishedAt.toISOString(),
      duration_ms: finishedAt.getTime() - startedAt.getTime(),
      http_status: httpStatus ?? (status === "success" ? 200 : 500),
      error_message: errorMessage ?? null,
      payload,
    });
  };
  try {
    const { data, error } = await supabase.rpc("process_due_contracts");
    if (error) throw error;
    await logRun("success", { generated: data });
    return new Response(JSON.stringify({ ok: true, generated: data }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    await logRun("failure", {}, String(e), 500);
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});