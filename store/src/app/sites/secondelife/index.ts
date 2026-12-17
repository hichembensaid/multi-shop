import { SiteDefinition } from '../_core/site.model';

export const site: SiteDefinition = {
  id: 'secondelife',
  domains: ['secondelife.tn', 'www.secondelife.tn'],
  config: {
    footerIntro: 'Du mobilier de seconde main, restauré avec soin et donné une seconde vie.',
    footerUniverses: [{ label: 'Mobilier', cat: 'secondelife-mobilier' }],
  },
};
