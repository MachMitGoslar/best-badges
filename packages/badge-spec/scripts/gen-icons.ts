import { existsSync } from 'node:fs';
// Erzeugt src/icons.generated.ts aus einem kuratierten Ausschnitt von Tabler Icons (MIT).
// Aufruf: pnpm --filter @best-badges/badge-spec gen:icons
import { readFileSync, writeFileSync } from 'node:fs';
// Das Paket gibt seine JSON-Dateien nicht über "exports" frei, daher direkter Pfad.
// Paketordner über die Modulauflösung finden (pnpm legt ihn je nach node-linker woanders ab)
function findPkg(): URL {
  for (let dir = new URL('../', import.meta.url); dir.pathname !== '/'; dir = new URL('../', dir)) {
    const candidate = new URL('node_modules/@tabler/icons/', dir);
    if (existsSync(new URL('package.json', candidate))) return candidate;
  }
  throw new Error('@tabler/icons nicht gefunden');
}
const pkgDir = findPkg();
const all = JSON.parse(readFileSync(new URL('tabler-nodes-outline.json', pkgDir), 'utf8')) as Record<string, [string, Record<string, string>][]>;
const version = (JSON.parse(readFileSync(new URL('package.json', pkgDir), 'utf8')) as { version: string }).version;

// Gruppen in Anzeigereihenfolge; je Gruppe id → deutsche Bezeichnung für den Editor.
// Auswahlregel: nur Motive, die auf einer Medaille in kleiner Größe noch lesbar sind (wenige, kräftige Formen).
const CATALOG: { id: string; label: string; icons: Record<string, string> }[] = [
  { id: 'auszeichnung', label: 'Auszeichnung & Symbole', icons: {
    star: 'Stern', stars: 'Sterne', heart: 'Herz', sparkles: 'Funkeln', flame: 'Feuer', trophy: 'Pokal', medal: 'Medaille',
    award: 'Auszeichnung', crown: 'Krone', diamond: 'Diamant', key: 'Schlüssel', lock: 'Schloss', door: 'Tür', flag: 'Ziel',
    pennant: 'Wimpel', clock: 'Zeit', hourglass: 'Sanduhr', rocket: 'Start', bolt: 'Energie', infinity: 'Unendlich',
    'circle-check': 'Geschafft', 'thumb-up': 'Daumen hoch', eye: 'Entdecken', search: 'Suchen',
    'question-mark': 'Geheimnis', 'stack-2': 'Sammlung', world: 'Welt', anchor: 'Anker',
  } },
  { id: 'natur', label: 'Natur & Harz', icons: {
    tree: 'Baum', trees: 'Wald', leaf: 'Blatt', 'plant-2': 'Pflanze', seedling: 'Keimling', flower: 'Blume',
    clover: 'Kleeblatt', cactus: 'Kaktus', mushroom: 'Pilz', wheat: 'Getreide', mountain: 'Berg', sunrise: 'Sonnenaufgang',
    sun: 'Sonne', moon: 'Mond', 'moon-stars': 'Sternenhimmel', cloud: 'Wolke', 'cloud-rain': 'Regen',
    'cloud-storm': 'Gewitter', rainbow: 'Regenbogen', wind: 'Wind', droplet: 'Wasser', ripple: 'Wellen', recycle: 'Umwelt',
    tent: 'Zelt', campfire: 'Lagerfeuer', backpack: 'Rucksack', binoculars: 'Fernglas', compass: 'Kompass',
    'map-pin': 'Ort', 'map-2': 'Karte', route: 'Route', 'direction-sign': 'Wegweiser', walk: 'Wandern',
    trekking: 'Trekking', axe: 'Axt', shovel: 'Schaufel', 'garden-cart': 'Schubkarre',
  } },
  { id: 'tiere', label: 'Tiere', icons: {
    paw: 'Tiere', dog: 'Hund', cat: 'Katze', horse: 'Pferd', horseshoe: 'Hufeisen', pig: 'Schwein', deer: 'Hirsch',
    feather: 'Vogel', fish: 'Fisch', butterfly: 'Schmetterling', bug: 'Käfer', spider: 'Spinne',
  } },
  { id: 'welterbe', label: 'Bergbau & Welterbe', icons: {
    pick: 'Bergbau', 'building-tunnel': 'Stollen', wheel: 'Wagenrad', coins: 'Münzen', 'building-castle': 'Burg',
    'building-fortress': 'Festung', tower: 'Turm', wall: 'Stadtmauer', 'building-arch': 'Torbogen',
    'building-cottage': 'Häuschen', 'building-church': 'Kirche', cross: 'Kreuz', bell: 'Glocke',
    'building-monument': 'Denkmal', 'building-bank': 'Museum', windmill: 'Windmühle', shield: 'Wappen', swords: 'Ritter',
  } },
  { id: 'sport', label: 'Sport & Bewegung', icons: {
    run: 'Laufen', bike: 'Radfahren', swimming: 'Schwimmen', 'ball-football': 'Fußball', 'ball-basketball': 'Basketball',
    'ball-volleyball': 'Volleyball', 'play-handball': 'Handball', 'ball-tennis': 'Tennis', 'ping-pong': 'Tischtennis',
    'ball-bowling': 'Kegeln', golf: 'Golf', karate: 'Kampfsport', yoga: 'Yoga', stretching: 'Gymnastik', barbell: 'Fitness',
    'ski-jumping': 'Skispringen', snowboarding: 'Snowboard', skateboarding: 'Skaten', kayak: 'Kanu', sailboat: 'Segeln',
    'fish-hook': 'Angeln', bow: 'Bogenschießen', 'target-arrow': 'Zielscheibe', stopwatch: 'Stoppuhr',
    'shirt-sport': 'Trikot', shoe: 'Turnschuh',
  } },
  { id: 'kultur', label: 'Kultur & Kreatives', icons: {
    music: 'Musik', microphone: 'Bühne', 'microphone-2': 'Gesang', piano: 'Klavier', headphones: 'Kopfhörer',
    vinyl: 'Schallplatte', radio: 'Radio', 'masks-theater': 'Theater', 'building-circus': 'Zirkus', movie: 'Kino',
    camera: 'Foto', photo: 'Galerie', palette: 'Kunst', brush: 'Malen', scissors: 'Basteln', ballpen: 'Schreiben',
    news: 'Zeitung', ticket: 'Eintritt',
  } },
  { id: 'essen', label: 'Essen & Trinken', icons: {
    coffee: 'Café', teapot: 'Tee', 'tools-kitchen-2': 'Restaurant', 'chef-hat': 'Kochen', grill: 'Grillen', soup: 'Suppe',
    salad: 'Salat', pizza: 'Pizza', burger: 'Burger', bread: 'Brot', cheese: 'Käse', apple: 'Apfel', cherry: 'Kirschen',
    carrot: 'Gemüse', 'ice-cream-2': 'Eis', candy: 'Bonbon', lollipop: 'Lutscher', milk: 'Milch', beer: 'Bier',
    'glass-full': 'Wein', 'glass-cocktail': 'Cocktail', 'glass-champagne': 'Sekt',
  } },
  { id: 'handel', label: 'Handel & Arbeit', icons: {
    'shopping-bag': 'Einkauf', 'shopping-cart': 'Einkaufswagen', basket: 'Korb', 'building-store': 'Laden',
    tag: 'Preisschild', discount: 'Rabatt', receipt: 'Kassenbon', cash: 'Geldschein', wallet: 'Geldbörse',
    'currency-euro': 'Euro', scale: 'Waage', package: 'Paket', 'truck-delivery': 'Lieferung', 'building-warehouse': 'Lager',
    shirt: 'Mode', briefcase: 'Beruf', 'id-badge': 'Ausweis', hammer: 'Handwerk', tools: 'Werkzeug', paint: 'Streichen',
    tractor: 'Landwirtschaft',
  } },
  { id: 'feste', label: 'Feste & Jahreszeiten', icons: {
    cake: 'Feier', gift: 'Geschenk', confetti: 'Konfetti', balloon: 'Luftballon', 'calendar-event': 'Termin',
    'sun-high': 'Sommer', snowflake: 'Winter', snowman: 'Schneemann', 'christmas-tree': 'Weihnachtsbaum',
    'christmas-ball': 'Christbaumkugel', candle: 'Kerze', egg: 'Osterei', 'pumpkin-scary': 'Kürbis',
  } },
  { id: 'gemeinschaft', label: 'Gemeinschaft & Ehrenamt', icons: {
    users: 'Gemeinschaft', 'users-group': 'Gruppe', friends: 'Freunde', 'user-heart': 'Mitglied',
    'heart-handshake': 'Ehrenamt', home: 'Zuhause', 'home-heart': 'Nachbarschaft', 'message-circle': 'Gespräch',
    messages: 'Austausch', speakerphone: 'Aufruf', mail: 'Brief', 'clipboard-list': 'Planung', 'mood-smile': 'Lächeln',
    peace: 'Frieden', firetruck: 'Feuerwehr',
  } },
  { id: 'bildung', label: 'Bildung & Wissen', icons: {
    school: 'Schule', 'chalkboard-teacher': 'Unterricht', presentation: 'Vortrag', book: 'Buch', books: 'Bibliothek',
    bookmark: 'Lesezeichen', notebook: 'Heft', pencil: 'Stift', 'ruler-2': 'Lineal', 'alphabet-latin': 'ABC', math: 'Mathe',
    language: 'Sprachen', globe: 'Globus', microscope: 'Mikroskop', flask: 'Labor', atom: 'Wissenschaft',
    telescope: 'Teleskop', brain: 'Denken', bulb: 'Idee', 'clipboard-check': 'Prüfung', certificate: 'Zertifikat',
  } },
  { id: 'familie', label: 'Familie & Spiel', icons: {
    'mood-kid': 'Kind', 'baby-carriage': 'Kinderwagen', 'baby-bottle': 'Babyflasche', 'horse-toy': 'Schaukelpferd',
    puzzle: 'Rätsel', dice: 'Würfel', cards: 'Kartenspiel', chess: 'Brettspiel', 'chess-knight': 'Strategie',
    ghost: 'Gespenst', ufo: 'Ufo',
  } },
  { id: 'gesundheit', label: 'Gesundheit & Hilfe', icons: {
    heartbeat: 'Puls', activity: 'Aktivität', stethoscope: 'Arzt', pill: 'Medizin', 'first-aid-kit': 'Erste Hilfe',
    'medical-cross': 'Sanitäter', ambulance: 'Rettungswagen', 'fire-extinguisher': 'Feuerlöscher', lifebuoy: 'Rettungsring',
    dental: 'Zahn', ear: 'Hören', bed: 'Schlafen', wheelchair: 'Rollstuhl', accessible: 'Barrierefrei',
  } },
  { id: 'mobilitaet', label: 'Mobilität', icons: {
    train: 'Bahn', bus: 'Bus', car: 'Auto', 'charging-pile': 'Ladesäule', parking: 'Parken', scooter: 'Roller',
    'scooter-electric': 'E-Roller', motorbike: 'Motorrad', 'aerial-lift': 'Seilbahn', ship: 'Schiff', plane: 'Flugzeug',
    road: 'Straße', 'traffic-lights': 'Ampel', 'steering-wheel': 'Lenkrad',
  } },
  { id: 'digital', label: 'Digitales', icons: {
    'device-mobile': 'Smartphone', 'device-laptop': 'Laptop', 'device-desktop': 'Computer', wifi: 'WLAN', nfc: 'NFC',
    bluetooth: 'Bluetooth', code: 'Programmieren', 'terminal-2': 'Konsole', robot: 'Roboter', cpu: 'Chip',
    database: 'Daten', 'shield-lock': 'Datenschutz', at: 'E-Mail', click: 'Klick', 'device-gamepad-2': 'Gaming',
    cardboards: 'VR-Brille',
  } },
];

const seenLabels = new Map<string, string>();
const entries = CATALOG.flatMap((group) => Object.entries(group.icons).map(([id, label]) => {
  const nodes = all[id];
  if (!nodes) throw new Error(`Icon ${id} fehlt in Tabler ${version}`);
  const other = seenLabels.get(label);
  if (other) throw new Error(`Bezeichnung „${label}“ doppelt (${other}, ${id})`);
  seenLabels.set(label, id);
  return `  ${JSON.stringify(id)}: { label: ${JSON.stringify(label)}, group: ${JSON.stringify(group.id)}, nodes: ${JSON.stringify(nodes)} },`;
}));
const ids = CATALOG.flatMap((g) => Object.keys(g.icons));
const dupId = ids.find((id, i) => ids.indexOf(id) !== i);
if (dupId) throw new Error(`Icon ${dupId} steht in mehreren Gruppen`);
const groups = CATALOG.map((g) => `  { id: ${JSON.stringify(g.id)}, label: ${JSON.stringify(g.label)} },`);

writeFileSync(
  new URL('../src/icons.generated.ts', import.meta.url),
  `// GENERIERT von scripts/gen-icons.ts – nicht von Hand bearbeiten.
// Quelle: Tabler Icons ${version}, MIT-Lizenz, https://tabler.io/icons
// Koordinaten im 24×24-Raster, gedacht für stroke-width 2, runde Linienenden.

export type IconNode = [string, Record<string, string>];

/** Themengruppen für die Auswahl im Editor, in Anzeigereihenfolge. */
export const ICON_GROUPS = [
${groups.join('\n')}
] as const;
export type IconGroupId = (typeof ICON_GROUPS)[number]['id'];
export interface IconDef { label: string; group: IconGroupId; nodes: IconNode[] }

export const ICONS = {
${entries.join('\n')}
} as const satisfies Record<string, IconDef>;

export type IconId = keyof typeof ICONS;
export const ICON_IDS = Object.keys(ICONS) as IconId[];
`,
);
console.log(`${entries.length} Icons geschrieben (Tabler ${version}).`);
