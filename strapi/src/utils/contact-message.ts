export class ContactMessageError extends Error {}

type ContactMessageInput = {
  name: string; email: string; topic: 'order' | 'account' | 'seller' | 'payment' | 'other';
  url: string; message: string; isRead: false;
};

export function parseContactMessage(value: unknown): ContactMessageInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ContactMessageError('Les informations du message sont invalides.');
  }
  const body = value as Record<string, unknown>;
  function text(key: string, max: number, required = true) {
    const value = body[key];
    if (!required && value == null) return '';
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
      throw new ContactMessageError(`Veuillez verifier le champ "${key}".`);
    }
    return value.trim();
  }
  const name = text('name', 100);
  const email = text('email', 120);
  const topic = text('topic', 20);
  const url = text('url', 300, false);
  const message = text('message', 2000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ContactMessageError('Veuillez saisir une adresse email valide.');
  }
  if (topic !== 'order' && topic !== 'account' && topic !== 'seller' && topic !== 'payment' && topic !== 'other') {
    throw new ContactMessageError('Veuillez choisir un sujet valide.');
  }
  if (url) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new ContactMessageError('Veuillez saisir un lien HTTP ou HTTPS valide.');
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || /\s/.test(url)) {
      throw new ContactMessageError('Veuillez saisir un lien HTTP ou HTTPS valide.');
    }
  }
  return { name, email, topic, url, message, isRead: false };
}
