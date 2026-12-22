import { useCallback, useEffect, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { zipSync, strToU8 } from 'fflate';
import { downloadSiteBundle, getSiteBackups, importSiteBundle, restoreSiteBackup, type ManagedShop, type SiteBackup, type SiteImportReport } from '../api';
import { messageOf } from '../utils';
import Modal from './Modal';

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function SiteBundleDialog({ shop, onClose, onApplied }: { shop: ManagedShop; onClose: () => void; onApplied: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<SiteImportReport | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [backups, setBackups] = useState<SiteBackup[]>([]);

  const refreshBackups = useCallback(() => getSiteBackups(shop.id).then(setBackups).catch(() => setBackups([])), [shop.id]);
  useEffect(() => { void refreshBackups(); }, [refreshBackups]);

  async function restore(backup: SiteBackup) {
    if (!window.confirm(`Restaurer la sauvegarde du ${new Date(backup.createdAt).toLocaleString('fr-FR')} ? Le contenu actuel sera remplacé.`)) return;
    setBusy(`restore:${backup.name}`);
    setError('');
    try {
      await restoreSiteBackup(shop.id, backup.name);
      onApplied();
    } catch (e) { setError(messageOf(e)); } finally { setBusy(null); void refreshBackups(); }
  }

  async function exportBundle() {
    setBusy('export');
    setError('');
    try { saveBlob(await downloadSiteBundle(shop.id), `${shop.tenant}-refonte.zip`); }
    catch (e) { setError(messageOf(e)); } finally { setBusy(null); }
  }

  async function submit(apply: boolean) {
    if (!file) return;
    setBusy(apply ? 'apply' : 'check');
    setError('');
    try {
      const result = await importSiteBundle(shop.id, file, apply);
      setReport(result);
      if (result.applied) onApplied();
      if (result.applied) void refreshBackups();
    } catch (e) { setError(messageOf(e)); } finally { setBusy(null); }
  }

  function downloadStyles() {
    if (!report) return;
    const files = Object.fromEntries(Object.entries(report.styles).map(([name, css]) => [`styles/${name}`, strToU8(css)]));
    saveBlob(new Blob([zipSync(files) as BlobPart], { type: 'application/zip' }), `${shop.tenant}-styles.zip`);
  }

  const valid = !!report && !report.errors.length;
  const cssCount = report ? Object.keys(report.styles).length : 0;

  return (
    <Modal className="details-dialog" label="Refonte de la boutique" titleId="site-bundle-title" onClose={() => !busy && onClose()}>
      <div className="message-detail-heading">
        <h2 id="site-bundle-title">Refonte de {shop.name}</h2>
        <button type="button" className="icon-button" onClick={onClose} disabled={!!busy} aria-label="Fermer"><X size={20} /></button>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}

      <h3>1. Exporter pour l’IA</h3>
      <p>Pack ZIP : CSS du site, seed et images (modifiables), plus CSS partagées, templates HTML et HTML rendu (lecture seule) et un fichier d’instructions pour l’IA.</p>
      <button type="button" className="secondary-button" disabled={!!busy} onClick={() => void exportBundle()}>
        <Download size={16} /> {busy === 'export' ? 'Préparation…' : 'Télécharger le pack'}
      </button>

      <h3>2. Importer le pack modifié</h3>
      <p>Le contenu (catalogue, blog, pages, accueil, réglages) est <strong>remplacé</strong> par le seed. Les commandes, messages et réservations sont conservés. Les CSS sont validées puis <strong>enregistrées dans la boutique</strong> et appliquées automatiquement après les feuilles du site (aucune copie manuelle).</p>
      <label className="form-field"><span>Fichier ZIP</span>
        <input type="file" accept=".zip,application/zip" disabled={!!busy} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setReport(null); setConfirmed(false); }} />
      </label>
      <div className="modal-actions">
        <button type="button" className="secondary-button" disabled={!file || !!busy} onClick={() => void submit(false)}>
          <Upload size={16} /> {busy === 'check' ? 'Vérification…' : 'Vérifier'}
        </button>
      </div>

      {report && (
        <div role="status">
          {report.errors.length > 0 && <div className="notice-error"><strong>Erreurs ({report.errors.length})</strong><ul>{report.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
          {report.warnings.length > 0 && <div className="notice-error"><strong>Avertissements</strong><ul>{report.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}
          {valid && (
            <div className={report.applied ? 'notice-success' : undefined}>
              <p>
                {report.applied ? 'Import appliqué : ' : 'Pack valide : '}
                {report.summary.products} produit(s), {report.summary.categories} catégorie(s), {report.summary.blogs} article(s), {report.summary.pages} page(s), {report.summary.images} image(s).
              </p>
              {cssCount > 0 && <button type="button" className="secondary-button" onClick={downloadStyles}><Download size={16} /> Télécharger les {cssCount} CSS validées</button>}
            </div>
          )}
          {valid && !report.applied && (
            <>
              <label className="form-field"><span>
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> Je confirme le remplacement du contenu de « {shop.name} »
              </span></label>
              <div className="modal-actions">
                <button type="button" className="primary-button save-button" disabled={!confirmed || !!busy} onClick={() => void submit(true)}>
                  {busy === 'apply' ? 'Import en cours…' : 'Appliquer l’import'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <h3>3. Sauvegardes</h3>
      <p>Une sauvegarde du contenu est créée automatiquement avant chaque import (10 conservées). Restaurer remplace le contenu actuel (une sauvegarde est créée avant).</p>
      {backups.length === 0 ? <p>Aucune sauvegarde pour le moment.</p> : (
        <ul>
          {backups.map((b) => (
            <li key={b.name}>
              {new Date(b.createdAt).toLocaleString('fr-FR')} — {b.label} ({b.counts.products} produits, {b.counts.blogs} articles, {b.counts.pages} pages){' '}
              <button type="button" className="secondary-button" disabled={!!busy} onClick={() => void restore(b)}>
                {busy === `restore:${b.name}` ? 'Restauration…' : 'Restaurer'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
