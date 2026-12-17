// Génère src/app/sites/_core/sites.generated.ts : un site = un dossier src/app/sites/<id>/ avec un index.ts
// qui exporte `site`. Lancé automatiquement avant start/build/test (`npm run sites:generate`).
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sitesDir = join(import.meta.dirname, '..', 'src', 'app', 'sites');
const ids = readdirSync(sitesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_') && d.name !== 'default')
  .map((d) => d.name)
  .filter((id) => existsSync(join(sitesDir, id, 'index.ts')))
  .sort();

const toIdent = (id) => 'site_' + id.replace(/[^a-zA-Z0-9]/g, '_');
const lines = [
  '// Fichier généré par scripts/generate-sites.mjs — ne pas modifier.',
  "import type { SiteDefinition } from './site.model';",
  ...ids.map((id) => `import { site as ${toIdent(id)} } from '../${id}';`),
  '',
  `export const GENERATED_SITES: SiteDefinition[] = [${ids.map(toIdent).join(', ')}];`,
  '',
];
writeFileSync(join(sitesDir, '_core', 'sites.generated.ts'), lines.join('\n'));
console.log(`sites: ${ids.join(', ') || '(aucun)'}`);
