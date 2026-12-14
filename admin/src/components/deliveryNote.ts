import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import type { Entry, Settings } from '../api';
import { recordString, relationRecords, slugify } from './resourceUtils';

function object(value: unknown): Record<string, unknown> {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  return relationRecords(parsed)[0] ?? {};
}

function text(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = recordString(record[key]);
    if (value) return value;
  }
  return '';
}

function amount(cents: unknown, currency: string): string {
  return typeof cents === 'number' && Number.isFinite(cents)
    ? `${(cents / 100).toFixed(2).replace('.', ',')} ${currency}` : 'Non renseigne';
}

export function createDeliveryNote(order: Entry, settings: Settings): { pdf: jsPDF; filename: string } {
  const customer = object(order.customer);
  const shipping = object(order.shipping);
  const rawItems: unknown = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
  const items = relationRecords(rawItems);
  if (!items.length) throw new Error('Cette commande ne contient aucun article. Le bon ne peut pas etre genere.');
  const reference = order.externalId || order.documentId || String(order.id);
  const currency = text(settings, ['currency']) || 'DT';
  const company = text(settings, ['siteName']);
  if (!company) throw new Error('Renseignez le nom de la boutique dans les parametres avant de generer le bon.');
  const date = order.createdAt ? new Date(order.createdAt) : null;
  const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
  pdf.setProperties({ title: `Bon de livraison - ${reference}`, author: company, subject: 'Bon de livraison' });
  const green: [number, number, number] = [35, 74, 57];
  const payment = text(order, ['paymentMethod']);
  const address = [
    text(shipping, ['address', 'addressLine']),
    text(shipping, ['city']), text(shipping, ['governorate']), text(shipping, ['postalCode']),
  ].filter(Boolean).join(', ') || text(customer, ['shippingAddress', 'address']);
  let y = 20;
  const write = (value: string, size = 10, bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    const lines: string[] = pdf.splitTextToSize(value, 180);
    for (const line of lines) {
      if (y > 270) { pdf.addPage(); y = 20; }
      pdf.text(line, 15, y);
      y += size * 0.45 + 1;
    }
    y += 2;
  };
  pdf.setTextColor(...green);
  write(company, 17, true);
  pdf.setTextColor(40);
  const companyAddress = [
    text(settings, ['addressLine']), text(settings, ['postalCode']), text(settings, ['city']), text(settings, ['country']),
  ].filter(Boolean).join(', ');
  if (companyAddress) write(companyAddress);
  const contact = [text(settings, ['phone']), text(settings, ['email'])].filter(Boolean).join(' | ');
  if (contact) write(contact);
  y += 5;
  write('BON DE LIVRAISON', 19, true);
  write(`Reference commande : ${reference}`, 10, true);
  write(`Date de commande : ${date && Number.isFinite(date.getTime()) ? date.toLocaleDateString('fr-FR') : 'Non renseignee'}`);
  write(`Destinataire : ${text(customer, ['fullName', 'name']) || 'Non renseigne'}`, 11, true);
  const fiscalId = text(order, ['fiscalId']);
  const cin = text(order, ['cin']);
  if (fiscalId) write(`Matricule fiscal : ${fiscalId}`);
  if (cin) write(`CIN : ${cin}`);
  write(`Telephone : ${text(customer, ['phone', 'telephone']) || 'Non renseigne'}`);
  const email = text(customer, ['email']);
  if (email) write(`Email : ${email}`);
  write(`Adresse de livraison : ${address || 'Non renseignee'}`);
  const mode = text(shipping, ['method', 'name', 'mode']);
  if (mode) write(`Livraison : ${mode}`);
  if (payment) write(`Paiement : ${payment === 'cash_on_delivery' ? 'Especes a la livraison' : payment}`);
  const note = text(shipping, ['note']);
  if (note) write(`Remarque : ${note}`);
  y += 3;
  const rows = items.map((item, index) => {
    const quantity = typeof item.quantity === 'number' && Number.isFinite(item.quantity) ? item.quantity : null;
    // Historical orders store "price" in dinars; storefront orders store "priceCents".
    const price = typeof item.priceCents === 'number' ? item.priceCents
      : typeof item.price === 'number' ? Math.round(item.price * 100) : null;
    return [
      String(index + 1), text(item, ['name', 'title']) || `Article ${index + 1}`,
      quantity === null ? 'Non renseignee' : String(quantity),
      amount(price, currency), amount(price !== null && quantity !== null ? price * quantity : null, currency),
    ];
  });
  autoTable(pdf, {
    startY: y,
    margin: { top: 18, right: 15, bottom: 22, left: 15 },
    head: [['N°', 'Article', 'Quantite', 'Prix unitaire', 'Montant']],
    body: rows,
    theme: 'striped',
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, overflow: 'linebreak' },
    headStyles: { fillColor: green },
    columnStyles: { 0: { cellWidth: 10 }, 1: { cellWidth: 80 }, 2: { cellWidth: 20 }, 3: { cellWidth: 35 }, 4: { cellWidth: 35 } },
    rowPageBreak: 'avoid',
    didDrawPage: (data) => { y = data.cursor?.y ?? 20; },
  });
  y += 10;
  write(`Sous-total : ${amount(order.subtotalCents, currency)}`);
  if (typeof order.totalCents === 'number' && typeof order.subtotalCents === 'number' && order.totalCents > order.subtotalCents) {
    write(`Frais complementaires : ${amount(order.totalCents - order.subtotalCents, currency)}`);
  }
  write(`Total commande : ${amount(order.totalCents, currency)}`, 12, true);
  write('Frais de livraison : selon les conditions convenues pour cette commande.', 9);
  if (y > 225) { pdf.addPage(); y = 20; }
  y += 8;
  write('Articles recus : ______________________________________________');
  write('Date de livraison : ___________________________________________');
  write('Signature du livreur :                   Signature du destinataire :', 10, true);
  y += 18;
  write('Ce bon de livraison ne constitue pas une facture ni une preuve de paiement.', 8);
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100);
    pdf.text(`Bon de livraison | ${reference}`, 15, 287, { maxWidth: 150 });
    pdf.text(`${page} / ${pages}`, 195, 287, { align: 'right' });
  }
  return { pdf, filename: `bon-livraison-${slugify(reference) || order.id}.pdf` };
}
