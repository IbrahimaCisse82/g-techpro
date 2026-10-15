import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { PDFDocument, StandardFonts, rgb } from "https://esm.sh/pdf-lib@1.17.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface ReqBody {
  document_id: string;
}

const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR").format(Number(n || 0)) + " FCFA";
const fDate = (d: string) =>
  new Date(d).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supaUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
        Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await supaUser.auth.getClaims(token);
    if (claimsErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { document_id }: ReqBody = await req.json();
    if (!document_id) {
      return new Response(JSON.stringify({ error: "document_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch document with the user's identity to enforce RLS
    const { data: doc, error: docErr } = await supaUser
      .from("documents")
      .select("*, clients(raison_sociale, email, phone, city, address)")
      .eq("id", document_id)
      .maybeSingle();
    if (docErr || !doc) {
      return new Response(JSON.stringify({ error: "Document not found or forbidden" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supaSvc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const frozenPath = `${doc.company_id}/${doc.type}/${doc.id}.pdf`;
    if (doc.number && doc.pdf_hash) {
      const { data: s0 } = await supaSvc.storage.from("documents-pdf").createSignedUrl(frozenPath, 3600);
      if (s0) {
        return new Response(JSON.stringify({ url: s0.signedUrl, path: frozenPath, number: doc.number, frozen: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    const { data: lines } = await supaUser
      .from("line_items")
      .select("*")
      .eq("document_id", document_id);

    const { data: company } = await supaUser
      .from("companies")
      .select("name")
      .eq("id", doc.company_id)
      .maybeSingle();

    // ============ PDF generation ============
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595, 842]); // A4
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const blue = rgb(0.15, 0.39, 0.92);
    const dark = rgb(0.12, 0.16, 0.22);
    const grey = rgb(0.42, 0.45, 0.5);
    const light = rgb(0.95, 0.96, 0.98);

    let y = 800;
    const left = 40;

    // Header brand
    page.drawText("G-TechPro", {
      x: left, y, size: 22, font: bold, color: blue,
    });
    page.drawText(company?.name ?? "Plateforme de gestion technique", {
      x: left, y: y - 14, size: 9, font, color: grey,
    });

    const title =
      doc.type === "devis" ? "DEVIS" : doc.type === "avoir" ? "AVOIR" : "FACTURE";
    page.drawText(title, { x: 470, y, size: 20, font: bold, color: blue });
    page.drawText(doc.number, {
      x: 470, y: y - 16, size: 11, font: bold, color: dark,
    });

    // Divider
    y -= 38;
    page.drawLine({
      start: { x: left, y }, end: { x: 555, y },
      thickness: 1, color: light,
    });
    y -= 24;

    // Client + meta boxes
    const cli = doc.clients ?? {};
    page.drawRectangle({ x: left, y: y - 70, width: 240, height: 70, color: light });
    page.drawText("DESTINATAIRE", { x: left + 10, y: y - 14, size: 8, font: bold, color: grey });
    page.drawText(cli.raison_sociale ?? "—", { x: left + 10, y: y - 30, size: 11, font: bold, color: dark });
    if (cli.email) page.drawText(String(cli.email), { x: left + 10, y: y - 44, size: 9, font, color: dark });
    if (cli.phone) page.drawText(String(cli.phone), { x: left + 10, y: y - 56, size: 9, font, color: dark });

    page.drawRectangle({ x: 305, y: y - 70, width: 250, height: 70, color: light });
    page.drawText("DÉTAILS", { x: 315, y: y - 14, size: 8, font: bold, color: grey });
    page.drawText("Date : " + fDate(doc.issue_date), { x: 315, y: y - 30, size: 10, font, color: dark });
    page.drawText("Statut : " + (doc.payment_status ?? doc.status), { x: 315, y: y - 44, size: 10, font, color: dark });
    if (doc.intervention_id)
      page.drawText("Lié à intervention", { x: 315, y: y - 56, size: 9, font, color: grey });

    y -= 90;

    // Line items header
    page.drawRectangle({ x: left, y: y - 18, width: 515, height: 22, color: rgb(0.12, 0.23, 0.37) });
    const white = rgb(1, 1, 1);
    page.drawText("Description", { x: left + 8, y: y - 12, size: 9, font: bold, color: white });
    page.drawText("Qté", { x: 320, y: y - 12, size: 9, font: bold, color: white });
    page.drawText("PU", { x: 380, y: y - 12, size: 9, font: bold, color: white });
    page.drawText("Total", { x: 490, y: y - 12, size: 9, font: bold, color: white });
    y -= 28;

    for (const l of lines ?? []) {
      if (y < 120) { y = 800; pdf.addPage([595, 842]); }
      const total = Number(l.quantity) * Number(l.unit_price);
      page.drawText(String(l.description ?? "").slice(0, 60), { x: left + 8, y, size: 9, font, color: dark });
      page.drawText(`${l.quantity} ${l.unit ?? ""}`, { x: 320, y, size: 9, font, color: dark });
      page.drawText(fmt(l.unit_price), { x: 380, y, size: 9, font, color: dark });
      page.drawText(fmt(total), { x: 490, y, size: 9, font: bold, color: dark });
      y -= 16;
      page.drawLine({ start: { x: left, y: y + 4 }, end: { x: 555, y: y + 4 }, thickness: 0.3, color: light });
    }

    // Totals
    y -= 20;
    const tx = 380;
    const drawRow = (label: string, val: string, b = false, color = dark) => {
      page.drawText(label, { x: tx, y, size: 10, font: b ? bold : font, color });
      page.drawText(val, { x: 490, y, size: 10, font: b ? bold : font, color });
      y -= 16;
    };
    drawRow("Sous-total HT", fmt(doc.subtotal));
    if (doc.discount_amount > 0) drawRow("Remise", "-" + fmt(doc.discount_amount));
    drawRow(`TVA ${doc.tax_rate}%`, fmt(doc.tax_amount));
    y -= 4;
    page.drawLine({ start: { x: tx, y: y + 8 }, end: { x: 555, y: y + 8 }, thickness: 1.2, color: blue });
    drawRow("TOTAL TTC", fmt(doc.total), true, blue);

    if (doc.notes) {
      y -= 20;
      page.drawText("Notes :", { x: left, y, size: 9, font: bold, color: grey });
      y -= 12;
      const wrapped = String(doc.notes).match(/.{1,90}/g) ?? [];
      for (const w of wrapped) {
        page.drawText(w, { x: left, y, size: 9, font, color: dark });
        y -= 12;
      }
    }

    // Footer
    page.drawText(
      `G-TechPro — Document généré le ${fDate(new Date().toISOString())} — ${doc.number}`,
      { x: left, y: 40, size: 8, font, color: grey }
    );

    const pdfBytes = await pdf.save();

    // Upload with service role (bypasses RLS but path is checked)
    const supaService = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const path = `${doc.company_id}/${doc.type}/${doc.id}.pdf`;
    const { error: upErr } = await supaService.storage
      .from("documents-pdf")
      .upload(path, pdfBytes, {
        contentType: "application/pdf",
        upsert: true,
      });
    if (upErr) {
      return new Response(JSON.stringify({ error: upErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Scelle la copie figée d'un document émis (empreinte SHA-256 du PDF)
    if (doc.number && !doc.pdf_hash) {
      const digest = await crypto.subtle.digest("SHA-256", pdfBytes);
      const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
      await supaService.from("documents").update({ pdf_hash: hex }).eq("id", doc.id);
    }

    const { data: signed, error: signErr } = await supaService.storage
      .from("documents-pdf")
      .createSignedUrl(path, 60 * 60); // 1h
    if (signErr || !signed) {
      return new Response(JSON.stringify({ error: signErr?.message ?? "sign error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ url: signed.signedUrl, path, number: doc.number }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("generate-document-pdf error", e);
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});