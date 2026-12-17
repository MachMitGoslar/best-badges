// Erzeugt das App-Symbol (1024 × 1024, ohne Transparenz, wie Apple es verlangt) aus denselben Quellen wie die App:
// Medaille aus badge-render auf dem Kaffee-Nachthimmel der Design-Tokens. Gerendert mit Chrome im Headless-Modus.
// Aufruf: pnpm --filter @best-badges/app gen:icon  [--dev]  (--dev: Variante mit Band „DEV“ für die .dev-App)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderBadgeSvg } from '@best-badges/badge-render';
import { game } from '@best-badges/design-tokens';
import type { BadgeSpec } from '@best-badges/badge-spec';

const dev = process.argv.includes('--dev');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(CHROME)) throw new Error('Google Chrome wird zum Rendern gebraucht');

const spec: BadgeSpec = { version: 1, frame: 'classic', emblem: { shape: 'circle', pattern: 'rays', motif: { type: 'icon', ref: 'star' }, palette: 'mango' } } as BadgeSpec;
const medal = renderBadgeSvg(spec, { tier: 4, tierCount: 5, size: 800, idPrefix: 'i' });

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:1024px;height:1024px;overflow:hidden;background:${game.nightBottom}}
.bg{position:absolute;inset:0;background:
  radial-gradient(circle at 50% 46%, ${game.nebula.replace('0.22', '0.55')} 0%, transparent 58%),
  radial-gradient(circle at 50% 50%, rgba(252,206,76,0.22) 0%, transparent 46%),
  linear-gradient(180deg, ${game.nightTop} 0%, ${game.nightMid} 55%, ${game.nightBottom} 100%)}
.m{position:absolute;left:112px;top:104px;width:800px;height:800px;filter:drop-shadow(0 24px 40px rgba(0,0,0,.55))}
.m svg{width:100%;height:100%}
.dev{position:absolute;left:0;right:0;bottom:0;height:150px;background:#c0392b;color:#fff;font:800 96px/150px -apple-system,Helvetica,sans-serif;text-align:center;letter-spacing:12px}
</style></head><body><div class="bg"></div><div class="m">${medal}</div>${dev ? '<div class="dev">DEV</div>' : ''}</body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'bb-icon-'));
writeFileSync(join(dir, 'icon.html'), html);
const out = new URL(`../assets/${dev ? 'icon-dev' : 'icon'}.png`, import.meta.url).pathname;
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1024,1024',
  `--screenshot=${out}`, `file://${join(dir, 'icon.html')}`], { stdio: 'ignore' });
console.log(`App-Symbol geschrieben: ${out}`);
