// Edge function: Export FEC (Fichier des Écritures Comptables) CSV
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FEC_HEADERS = [
  "JournalCode","JournalLib","EcritureNum","EcritureDate","CompteNum","CompteLib",
  "CompAuxNum","CompAuxLib","PieceRef","PieceDate","EcritureLib","Debit","Credit",
  "EcritureLet","DateLet","ValidDate","Montantdevise","Idevise"
];

const csvEscape = (v: string | number | null | undefined) => {
  if (v === null || v === undefined) return "";
  const s = String(v).replace(/[\t\r\n]/g, " ");
  return s;
};

const fmtDate = (d: string) => d ? d.replace(/-/g, "").substring(0, 8) : "";
const fmtAmount = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } }
    );
    const { data: claims } = await supabase.auth.getClaims(auth.replace("Bearer ", ""));
    if (!claims?.claims?.sub) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const url = new URL(req.url);
    const fromDate = url.searchParams.get("from") || `${new Date().getFullYear()}-01-01`;
    const toDate = url.searchParams.get("to") || new Date().toISOString().slice(0, 10);

    const { data: docs, error } = await supabase
      .from("documents")
      .select("id, number, type, issue_date, total, subtotal, tax_amount, clients(raison_sociale)")
      .in("type", ["facture", "avoir"])
      .gte("issue_date", fromDate)
      .lte("issue_date", toDate)
      .order("issue_date");
    if (error) throw error;

    const lines: string[] = [FEC_HEADERS.join("\t")];
    let ecrNum = 1;
    const today = fmtDate(new Date().toISOString().slice(0, 10));

    for (const d of (docs || [])) {
      const date = fmtDate(d.issue_date);
      const isAvoir = d.type === "avoir";
      const lib = `${isAvoir ? "Avoir" : "Facture"} ${d.number}`;
      const cli: any = (d as any).clients;
      const cliName = cli?.raison_sociale || "Client";
      const auxNum = `411${String(ecrNum).padStart(4, "0")}`;
      // Facture : Débit 411 / Crédit 706 + 44571. Avoir : sens inversé (montants négatifs -> on bascule les colonnes).
      const dr = (cents: number) => (cents >= 0 ? fmtAmount(cents) : "0,00");
      const cr = (cents: number) => (cents < 0 ? fmtAmount(-cents) : "0,00");
      lines.push([
        "VE","Ventes",ecrNum,date,"411000","Clients",auxNum,cliName,d.number,date,lib,
        dr(d.total),cr(d.total),"","","","",""
      ].map(csvEscape).join("\t"));
      lines.push([
        "VE","Ventes",ecrNum,date,"706000","Prestations de services","","",d.number,date,lib,
        cr(d.subtotal),dr(d.subtotal),"","",today,"",""
      ].map(csvEscape).join("\t"));
      if (d.tax_amount && d.tax_amount !== 0) {
        lines.push([
          "VE","Ventes",ecrNum,date,"445710","TVA collectée","","",d.number,date,lib,
          cr(d.tax_amount),dr(d.tax_amount),"","",today,"",""
        ].map(csvEscape).join("\t"));
      }
      ecrNum++;
    }

    const csv = "\uFEFF" + lines.join("\n");
    const filename = `FEC_${fromDate}_${toDate}.txt`;
    return new Response(csv, {
      headers: {
        ...corsHeaders,
        "Content-Type": "text/tab-separated-values; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});