import { SiteDefinition } from '../_core/site.model';

export const site: SiteDefinition = {
  id: '__ID__',
  domains: ['__DOMAIN__', 'www.__DOMAIN__'],
  styles: [
    'tokens.css',
    'base.css', 'header.css', 'home.css', 'product-cards.css', 'product.css',
    'home-sections.css', 'footer.css', 'motion.css',
    'overrides.css',
  ],
  config: {
    footerIntro: '__TAGLINE__',
  },
};
