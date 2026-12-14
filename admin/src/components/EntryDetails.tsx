import { X } from 'lucide-react';
import { resources, type Entry, type ResourceKey } from '../api';
import Modal from './Modal';
import { displayName } from './resourceUtils';
import DeliveryNoteDownload from './DeliveryNoteDownload';

export default function EntryDetails({ entry, resource, onClose }: {
  entry: Entry;
  resource: ResourceKey;
  onClose: () => void;
}) {
  return (
    <Modal
      titleId="details-title"
      label={`Fiche ${resources[resource].singular}`}
      className="details-dialog"
      onClose={onClose}
    >
      <div className="editor-header">
        <div>
          <p className="eyebrow">Fiche complète</p>
          <h2 id="details-title">{displayName(entry, resource)}</h2>
        </div>
        <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
      </div>
      <pre className="details-json">{JSON.stringify(entry, null, 2)}</pre>
      {resource === 'orders' && (entry.fiscalId || entry.cin) && <section className="order-card">
        <h3>Identification du client</h3>
        {entry.fiscalId && <p><strong>Matricule fiscal :</strong> {entry.fiscalId}</p>}
        {entry.cin && <p><strong>CIN :</strong> {entry.cin}</p>}
      </section>}
      {resource === 'orders' && <DeliveryNoteDownload entry={entry} />}
      <div className="modal-actions">
        <button className="primary-button save-button" onClick={onClose}>Fermer</button>
      </div>
    </Modal>
  );
}
