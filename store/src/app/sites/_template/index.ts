import { SiteDefinition } from '../_core/site.model';

export const site: SiteDefinition = {
  id: '__ID__',
  domains: ['__DOMAIN__', 'www.__DOMAIN__'],
  config: {
    footerIntro: '__TAGLINE__',
    footerUniverses: [{ label: '__CATEGORY_NAME__', cat: '__ID__-categorie' }],
  },
};
