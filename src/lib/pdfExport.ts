import { fC, fD } from '@/lib/formatters';

interface LineItem {
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

interface DocData {
  number: string;
  type: string;
  issue_date: string;
  client_name: string;
  client_email?: string;
  client_phone?: string;
  client_city?: string;
  company_name?: string;
  subtotal: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  notes?: string | null;
  payment_status: string;
  lines: LineItem[];
}

export function generateDocumentPDF(doc: DocData) {
  const isDevis = doc.type === 'devis';
  const title = isDevis ? 'DEVIS' : doc.type === 'avoir' ? 'AVOIR' : 'FACTURE';

  const linesHTML = doc.lines.map(l => `
    <tr>
      <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${l.description}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:center;">${l.quantity} ${l.unit}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;">${Number(l.unit_price).toLocaleString('fr-FR')} FCFA</td>
      <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;">${(l.quantity * l.unit_price).toLocaleString('fr-FR')} FCFA</td>
    </tr>
  `).join('');

  const statusLabel: Record<string, string> = { en_attente: 'En attente', paye: 'Payé', accepte: 'Accepté', refuse: 'Refusé', retard: 'En retard' };
  const statusColor: Record<string, string> = { paye: '#059669', en_attente: '#d97706', retard: '#dc2626', accepte: '#2563eb', refuse: '#dc2626' };

  const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8">
<style>
  @page { margin: 0; size: A4; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1f2937; font-size: 13px; line-height: 1.5; }
  .page { width: 210mm; min-height: 297mm; padding: 24mm 20mm 20mm; position: relative; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 32px; }
  .brand { font-size: 22px; font-weight: 800; color: #2563eb; letter-spacing: -0.5px; }
  .brand-sub { font-size: 11px; color: #6b7280; margin-top: 2px; }
  .doc-badge { display: inline-block; padding: 6px 18px; border-radius: 6px; font-size: 16px; font-weight: 700; letter-spacing: 1px; }
  .doc-badge.devis { background: #eff6ff; color: #2563eb; }
  .doc-badge.facture { background: #f0fdf4; color: #059669; }
  .doc-badge.avoir { background: #fef3c7; color: #d97706; }
  .meta-row { display: flex; justify-content: space-between; margin-bottom: 28px; gap: 20px; }
  .meta-box { flex: 1; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px 16px; }
  .meta-box h4 { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #9ca3af; margin-bottom: 6px; }
  .meta-box p { font-size: 13px; margin: 2px 0; }
  .meta-box .name { font-weight: 700; font-size: 14px; color: #111827; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
  thead th { background: #1e3a5f; color: #fff; padding: 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
  thead th:first-child { border-radius: 6px 0 0 0; }
  thead th:last-child { border-radius: 0 6px 0 0; }
  .totals { margin-left: auto; width: 260px; }
  .totals .row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 13px; }
  .totals .row.total { font-size: 16px; font-weight: 800; color: #2563eb; border-top: 2px solid #2563eb; padding-top: 10px; margin-top: 6px; }
  .status-pill { display: inline-block; padding: 3px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; }
  .notes { background: #f9fafb; border-left: 3px solid #2563eb; padding: 10px 14px; border-radius: 0 6px 6px 0; margin-top: 20px; font-size: 12px; color: #4b5563; }
  .footer { position: absolute; bottom: 16mm; left: 20mm; right: 20mm; text-align: center; font-size: 10px; color: #9ca3af; border-top: 1px solid #e5e7eb; padding-top: 10px; }
</style></head><body>
<div class="page">
  <div class="header">
    <div>
      <div class="brand">🔧 G-TechPro</div>
      <div class="brand-sub">${doc.company_name || 'Plateforme de gestion technique'}</div>
    </div>
    <div style="text-align:right;">
      <div class="doc-badge ${doc.type}">${title}</div>
      <div style="margin-top:8px;font-size:14px;font-weight:700;color:#374151;">${doc.number}</div>
    </div>
  </div>

  <div class="meta-row">
    <div class="meta-box">
      <h4>Destinataire</h4>
      <p class="name">${doc.client_name}</p>
      ${doc.client_email ? `<p>${doc.client_email}</p>` : ''}
      ${doc.client_phone ? `<p>${doc.client_phone}</p>` : ''}
      ${doc.client_city ? `<p>${doc.client_city}</p>` : ''}
    </div>
    <div class="meta-box">
      <h4>Détails du document</h4>
      <p><strong>Date :</strong> ${fD(doc.issue_date)}</p>
      <p><strong>Statut :</strong> <span class="status-pill" style="background:${(statusColor[doc.payment_status] || '#6b7280')}20;color:${statusColor[doc.payment_status] || '#6b7280'}">${statusLabel[doc.payment_status] || doc.payment_status}</span></p>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="text-align:left;">Description</th>
        <th style="text-align:center;">Quantité</th>
        <th style="text-align:right;">Prix unitaire</th>
        <th style="text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${linesHTML}</tbody>
  </table>

  <div class="totals">
    <div class="row"><span>Sous-total HT</span><span>${doc.subtotal.toLocaleString('fr-FR')} FCFA</span></div>
    ${doc.discount_amount > 0 ? `<div class="row"><span>Remise</span><span style="color:#dc2626;">-${doc.discount_amount.toLocaleString('fr-FR')} FCFA</span></div>` : ''}
    <div class="row"><span>TVA ${doc.tax_rate}%</span><span>${doc.tax_amount.toLocaleString('fr-FR')} FCFA</span></div>
    <div class="row total"><span>TOTAL TTC</span><span>${doc.total.toLocaleString('fr-FR')} FCFA</span></div>
  </div>

  ${doc.notes ? `<div class="notes"><strong>Notes :</strong> ${doc.notes}</div>` : ''}

  <div class="footer">
    G-TechPro — Document généré le ${new Date().toLocaleDateString('fr-FR')} — ${doc.number}
  </div>
</div>
</body></html>`;

  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(() => { printWindow.print(); }, 500);
}
