const HEX = /^#[0-9a-f]{6}$/i;

export interface SiteTheme {
  primary: string;
  accent?: string | null;
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

const mix = (color: string, percent: number, base: string) => `color-mix(in srgb, ${color} ${percent}%, ${base})`;

/** Ombre teintée : la couleur principale assombrie, au format `R G B` attendu par les CSS partagées. */
function shadowRgb(hex: string): string {
  const channel = (start: number) => Math.round(parseInt(hex.slice(start, start + 2), 16) * 0.25);
  return `${channel(1)} ${channel(3)} ${channel(5)}`;
}

/**
 * Génère les jetons de design (équivalent d'un `tokens.css`) à partir de deux couleurs validées en hexadécimal.
 * Les couleurs dérivées utilisent `color-mix`, aucune valeur libre n'est injectée dans le CSS.
 */
export function buildThemeCss(theme: SiteTheme): string {
  if (!isHexColor(theme.primary)) return '';
  const primary = theme.primary;
  const accent = isHexColor(theme.accent) ? theme.accent : primary;
  const rgb = shadowRgb(primary);
  const ink = mix(primary, 25, '#111111');
  const body = mix(primary, 15, '#4a4a4a');
  const muted = mix(primary, 12, '#666666');
  const paper = mix(primary, 6, '#ffffff');
  const gradientEnd = mix(primary, 45, '#000000');
  return `:root{
--color-primary:${primary};
--color-primary-hover:${mix(primary, 82, '#000000')};
--color-primary-soft:${mix(primary, 12, '#ffffff')};
--color-primary-text:${mix(primary, 90, '#000000')};
--color-primary-light:${mix(primary, 55, '#ffffff')};
--color-primary-gradient-end:${gradientEnd};
--color-heading:${ink};
--color-text:${body};
--color-text-strong:${mix(primary, 30, '#1c1c1c')};
--color-text-muted:${muted};
--color-background:${paper};
--color-background-soft:${mix(primary, 3, '#ffffff')};
--color-background-warm:${paper};
--color-background-cream:${mix(primary, 10, '#ffffff')};
--color-surface-beige:${mix(primary, 12, '#ffffff')};
--color-info-soft:${mix(primary, 16, '#ffffff')};
--color-danger:#b4432f;
--color-danger-dark:#8f3322;
--color-success:#4a7a52;
--color-warning:#d5a253;
--color-rating-gold:#d5a253;
--lart-surface:${mix(primary, 3, '#ffffff')};
--lart-tile:${mix(primary, 10, '#ffffff')};
--lart-band:${mix(primary, 9, '#ffffff')};
--lart-line:${mix(primary, 22, '#ffffff')};
--lart-ink:${ink};
--lart-body:${body};
--lart-muted:${muted};
--lart-accent:${accent};
--lart-accent-hover:${mix(accent, 82, '#000000')};
--lart-accent-text:${mix(accent, 85, '#000000')};
--lart-accent-soft:${mix(accent, 16, '#ffffff')};
--lart-brass:${mix(accent, 40, '#ffffff')};
--lart-focus:${accent};
--lart-header-bg:${mix(paper, 92, 'transparent')};
--lart-nav-bg:${mix(paper, 94, 'transparent')};
--lart-font-display:"Cormorant Garamond",Georgia,"Times New Roman",serif;
--lart-radius:1rem;
--lart-radius-sm:0.75rem;
--lart-paper:${paper};
--lart-brand-from:${primary};
--lart-brand-to:${gradientEnd};
--lart-shadow-rgb:${rgb};
--lart-shadow:0 1px 2px rgb(${rgb} / 6%),0 10px 24px -14px rgb(${rgb} / 22%);
--lart-shadow-hover:0 2px 4px rgb(${rgb} / 8%),0 20px 36px -16px rgb(${rgb} / 32%);
--lart-ease:cubic-bezier(0.22,0.61,0.36,1);
}
[theme-color="dark"]{
--color-primary:${mix(primary, 80, '#ffffff')};
--color-primary-hover:${mix(primary, 65, '#ffffff')};
--color-text:#d6d6d6;
--color-text-strong:#ececec;
--color-text-muted:#b3b3b3;
--color-background-dark:#1c1c1c;
--color-info-soft:${mix(primary, 25, '#1c1c1c')};
--lart-surface:#2a2a2a;
--lart-tile:#353535;
--lart-band:#222222;
--lart-line:#404040;
--lart-ink:#f2f2f2;
--lart-body:#d6d6d6;
--lart-muted:#b3b3b3;
--lart-accent:${mix(accent, 85, '#ffffff')};
--lart-accent-hover:${mix(accent, 70, '#ffffff')};
--lart-accent-text:${mix(accent, 55, '#ffffff')};
--lart-accent-soft:${mix(accent, 25, '#1c1c1c')};
--lart-focus:${mix(accent, 55, '#ffffff')};
--lart-header-bg:rgb(42 42 42 / 94%);
--lart-nav-bg:rgb(42 42 42 / 94%);
}`;
}
