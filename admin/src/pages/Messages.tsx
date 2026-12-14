import { useEffect, useRef, useState } from 'react';
import { Eye, RefreshCw, X } from 'lucide-react';
import { getMessages, readMessage, type ContactMessage, type Pagination } from '../api';
import Modal from '../components/Modal';
import { messageOf } from '../utils';
import './messages.css';

const topics: Record<string, string> = {
  order: 'Commande et livraison', account: 'Compte et profil',
  seller: "Vendre sur L'Art du Meuble Office", payment: 'Paiement et remboursements',
  other: 'Autre chose',
};
const formatDate = (value: string) => new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(value));

export default function Messages() {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [selected, setSelected] = useState<ContactMessage | null>(null);
  const openingRef = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getMessages(page).then((response) => {
      if (!active) return;
      const lastPage = Math.max(1, response.meta.pagination.pageCount);
      if (page > lastPage) { setPage(lastPage); return; }
      setMessages(response.data);
      setPagination(response.meta.pagination);
    }).catch((error: unknown) => {
      if (active) setError(messageOf(error));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [page, revision]);

  async function openMessage(message: ContactMessage) {
    if (openingRef.current) return;
    openingRef.current = true;
    setOpening(message.documentId);
    setError('');
    try {
      const detail = await readMessage(message.documentId);
      if (!mounted.current) return;
      setSelected(detail);
      setMessages((current) => current.map((entry) => entry.documentId === detail.documentId ? detail : entry));
    } catch (error) {
      if (mounted.current) setError(messageOf(error));
    } finally {
      openingRef.current = false;
      if (mounted.current) setOpening(null);
    }
  }

  return (
    <div className="page-content">
      <div className="page-heading resource-heading">
        <div>
          <h1>Messages</h1>
          <p className="page-subtitle">Les demandes reçues depuis la page de contact, du plus récent au plus ancien.</p>
        </div>
        <div className="heading-actions">
          <span className="result-count">{pagination ? `${pagination.total} message${pagination.total > 1 ? 's' : ''}` : 'Chargement...'}</span>
          <button className="primary-button" disabled={loading || opening !== null} onClick={() => setRevision((value) => value + 1)}><RefreshCw size={16} /> Actualiser</button>
        </div>
      </div>
      {error && <div className="notice-error" role="alert">{error}</div>}
      <section className="panel resource-panel" aria-label="Messages reçus" aria-busy={loading}>
        {loading ? <div className="table-state" role="status">Chargement des messages...</div> : error ? (
          <div className="table-state">Impossible de charger ou de consulter les messages. Cliquez sur Actualiser pour réessayer.</div>
        ) : !messages.length ? <div className="table-state">Aucun message reçu pour le moment.</div> : (
          <div className="table-scroll" role="region" aria-label="Liste des messages" tabIndex={0}>
            <table className="messages-table">
              <thead><tr><th>Expéditeur</th><th>Sujet</th><th aria-sort="descending">Date de réception</th><th>Statut</th><th>Action</th></tr></thead>
              <tbody>{messages.map((message) => (
                <tr key={message.documentId} className={message.isRead ? '' : 'message-unread'}>
                  <td><strong>{message.name}</strong><span className="message-email">{message.email}</span></td>
                  <td>{topics[message.topic] ?? message.topic}</td>
                  <td><time dateTime={message.createdAt}>{formatDate(message.createdAt)}</time></td>
                  <td><span className={`status-pill ${message.isRead ? 'status-muted' : 'message-unread-pill'}`}>{message.isRead ? 'Lu' : 'Non lu'}</span></td>
                  <td><button className="row-action" disabled={opening !== null} onClick={() => void openMessage(message)} aria-label={`Consulter le message de ${message.name}`} title="Consulter"><Eye size={16} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {opening && <p className="table-state" role="status">Ouverture du message...</p>}
        {!loading && !error && pagination && pagination.total > 0 && (
          <nav className="pagination-controls" aria-label="Pagination des messages">
            <span>{(page - 1) * pagination.pageSize + 1}–{Math.min(page * pagination.pageSize, pagination.total)} sur {pagination.total}</span>
            <button disabled={page === 1 || opening !== null} onClick={() => setPage((value) => value - 1)}>Précédent</button>
            <span>Page {page} / {pagination.pageCount}</span>
            <button disabled={page >= pagination.pageCount || opening !== null} onClick={() => setPage((value) => value + 1)}>Suivant</button>
          </nav>
        )}
      </section>
      {selected && (
        <Modal className="details-dialog" label="Détail du message" titleId="message-detail-title" onClose={() => setSelected(null)}>
          <div className="message-detail-heading">
            <h2 id="message-detail-title">{topics[selected.topic] ?? selected.topic}</h2>
            <button className="icon-button" onClick={() => setSelected(null)} aria-label="Fermer"><X size={20} /></button>
          </div>
          <p><strong>{selected.name}</strong><br /><a href={`mailto:${selected.email}`}>{selected.email}</a></p>
          <p className="muted-cell"><time dateTime={selected.createdAt}>{formatDate(selected.createdAt)}</time> · Lu</p>
          {selected.url && <p className="message-link">Lien fourni : <a href={selected.url} target="_blank" rel="noopener noreferrer">{selected.url}</a></p>}
          <div className="message-body">{selected.message}</div>
        </Modal>
      )}
    </div>
  );
}
