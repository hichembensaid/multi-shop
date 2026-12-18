import { buildThemeCss, isHexColor } from './theme-css';
import { resolveSite } from './registry';

describe('thème dynamique', () => {
  it('accepte uniquement les couleurs #RRGGBB', () => {
    expect(isHexColor('#a1B2c3')).toBe(true);
    expect(isHexColor('red')).toBe(false);
    expect(isHexColor('#fff')).toBe(false);
    expect(isHexColor('#ffffff;}body{display:none')).toBe(false);
  });

  it('génère les jetons à partir des couleurs', () => {
    const css = buildThemeCss({ primary: '#2f5d4a', accent: '#c0392b' });
    expect(css).toContain('--color-primary:#2f5d4a;');
    expect(css).toContain('--lart-accent:#c0392b;');
    expect(css).toContain('--lart-shadow-rgb:12 23 19;');
  });

  it('ignore une couleur principale invalide', () => {
    expect(buildThemeCss({ primary: 'url(x)' })).toBe('');
  });
});

describe('résolution du site', () => {
  it('traite un hôte inconnu à nom de domaine comme une boutique dynamique', () => {
    expect(resolveSite('nouvelle-boutique.example.com')).toEqual({ id: 'nouvelle-boutique', dynamic: true, host: 'nouvelle-boutique.example.com' });
  });

  it('laisse vides localhost et les adresses IP', () => {
    expect(resolveSite('localhost:4200').blank).toBe(true);
    expect(resolveSite('127.0.0.1').blank).toBe(true);
  });

  it('préfère un site du registre', () => {
    expect(resolveSite('secondelife.tn').id).toBe('secondelife');
  });
});
