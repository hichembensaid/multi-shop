import { useState } from 'react';
import { Download } from 'lucide-react';
import { getSettings, type Entry } from '../api';
import { messageOf } from '../utils';

export default function DeliveryNoteDownload({ entry }: { entry: Entry }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setError('');
    try {
      const [settings, { createDeliveryNote }] = await Promise.all([
        getSettings(), import('./deliveryNote'),
      ]);
      const { pdf, filename } = createDeliveryNote(entry, settings);
      const url = URL.createObjectURL(pdf.output('blob'));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (downloadError) {
      setError(messageOf(downloadError));
    } finally {
      setDownloading(false);
    }
  }

  return <section className="order-card field-wide">
    <h3>Bon de livraison</h3>
    <p className="form-section-note">Téléchargez le bon PDF de cette commande avec les coordonnées de livraison, les articles et les emplacements de signature.</p>
    <button type="button" className="primary-button" onClick={download} disabled={downloading} aria-busy={downloading}>
      <Download size={17} aria-hidden="true" />
      {downloading ? 'Génération du PDF…' : 'Télécharger le bon de livraison (PDF)'}
    </button>
    {error && <div className="form-error" role="alert">{error}</div>}
  </section>;
}
