export const ANNOUNCEMENT_TONES = ['info', 'promo', 'alert'] as const;

export type AnnouncementTone = (typeof ANNOUNCEMENT_TONES)[number];
export type AnnouncementBar = {
  enabled: boolean;
  message: string;
  linkLabel: string;
  linkUrl: string;
  tone: AnnouncementTone;
  dismissible: boolean;
};
export type SiteLayout = { announcement?: AnnouncementBar };

const LINK_URL = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;

function text(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return '';
  return typeof value === 'string' && value.length <= max ? value.trim() : null;
}

// Valide la mise en page globale saisie dans l'admin ; les clés inconnues sont refusées.
export function parseLayout(input: unknown): { layout: SiteLayout } | { error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Mise en page invalide.' };
  const layout: SiteLayout = {};
  for (const [key, value] of Object.entries(input)) {
    if (key !== 'announcement') return { error: `Élément de mise en page inconnu : ${key}.` };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { error: 'Bandeau d\'annonce invalide.' };
    const raw = value as Record<string, unknown>;
    const message = text(raw.message, 300);
    const linkLabel = text(raw.linkLabel, 60);
    const linkUrl = text(raw.linkUrl, 500);
    if (message === null) return { error: 'Message du bandeau invalide (300 caractères maximum).' };
    if (linkLabel === null) return { error: 'Libellé du lien invalide (60 caractères maximum).' };
    if (linkUrl === null || (linkUrl && !LINK_URL.test(linkUrl))) return { error: 'Lien du bandeau invalide.' };
    const tone = raw.tone ?? 'info';
    if (!(ANNOUNCEMENT_TONES as readonly unknown[]).includes(tone)) return { error: 'Style du bandeau invalide.' };
    const enabled = raw.enabled === true;
    if (enabled && !message) return { error: 'Saisissez un message pour activer le bandeau.' };
    layout.announcement = {
      enabled, message, linkLabel, linkUrl,
      tone: tone as AnnouncementTone,
      dismissible: raw.dismissible === true,
    };
  }
  return { layout };
}

// Version publique : un bandeau désactivé ou vide n'est pas exposé.
export function publicLayout(layout: SiteLayout | null | undefined): SiteLayout {
  const bar = layout?.announcement;
  return bar?.enabled && bar.message ? { announcement: bar } : {};
}
