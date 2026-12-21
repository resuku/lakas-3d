import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ROOMS } from './data/rooms';
import { SCENES } from './data/scenes';
import { DEFAULT_VARIANTS } from './data/variants';
import { DEFAULT_LIGHT_PLANS } from './data/lightPlans';
import { DEFAULT_CHOICES } from './data/choices';
import { suggestFurniture } from './lib/furnitureSets';
import { findSubVariant } from './data/subVariants';
import { isSubDecor, subChoices, subDecor, subPicks } from './lib/subs';
import type { DecorItem, LightPlan, LightSettings, Variant } from './model/types';

/** Egy nézet, vagy két nézet egymás mellett ugyanarról: bal a fényjelenet, jobb a termékhű nézet. */
export type ViewMode = 'single' | 'split';
/** A teljes képernyős lapok: összevetés, szavazás és a kimutatások lapjai (ui/Overlay.tsx). */
export type OverlayId = 'compare' | 'vote' | 'products' | 'takeoff' | 'doors' | 'budget' | 'samples' | 'electrical' | 'checks' | 'data';
/** Az oldalsáv fülei (v17 óta feladat szerint): felületek, világítás, berendezés, továbbiak. */
export type SidebarTab = 'surfaces' | 'light' | 'furnish' | 'more';
export type Theme = 'system' | 'light' | 'dark';

export interface Layers {
  status: boolean;
  zones: boolean;
  dims: boolean;
  doorsOpen: boolean;
  /** Berendezési javaslat (kanapé, asztal, szőnyeg stb., data/furnishing.ts). */
  furniture: boolean;
  /** Elhelyezett dekorelemek (növények, képek, akusztikus panelek); alapból rejtve. */
  decor: boolean;
  /** Villamos pontok jelzése (dugaljak, kapcsolók, kiállások – room.electrical); alapból rejtve. */
  electrical: boolean;
}

export interface CamPose {
  pos: [number, number, number];
  target: [number, number, number];
}

interface State {
  roomId: string;
  viewMode: ViewMode;
  /** Teljes lakás nézet: minden helyiség a helyén; a kiválasztott helyiség a szerkesztett és a kamera célja. */
  whole: boolean;
  variants: Variant[];
  activeId: string;
  sceneId: string;
  light: LightSettings;
  layers: Layers;
  lightPlans: LightPlan[];
  activePlanId: string;
  /** Egyenként lekapcsolt lámpák (`${roomId}.${fixtureId}`), a 3D nézetben kattintással. */
  lampsOff: Record<string, boolean>;
  /** A J-javaslat kiválasztásakor a hozzá illesztett világítási terv is bekapcsol. */
  planFollowsVariant: boolean;
  /** Néző-szintű beállítások: csak ezen a gépen, a konfigurációs fájlba nem kerülnek. */
  viewerName: string;
  /** Tervezői mód (Beállítások menü): további rétegek, ellenőrzések, források, lámpák helye, fény finomhangolása. */
  details: boolean;
  /** Könnyített megjelenítés gyengébb gépekhez: árnyék nélkül, kisebb felbontással. */
  lowQuality: boolean;
  /** Termékhű nézet: semleges stúdiófény, Neutral tónusleképezés – a szemből látott felület a katalógusszínt mutatja. */
  productView: boolean;
  /** Helyi fotótextúrák (padló, ajtó, bútor a termékfotóból), ha a gépen vannak (lib/localTextures.ts). */
  photoTextures: boolean;
  helpSeen: boolean;
  /** Színtéma (Beállítások menü): a rendszer beállítása szerint, világos vagy sötét. A 3D nézetre nem hat. */
  theme: Theme;
  /** Az oldalsáv aktív füle. */
  sidebarTab: SidebarTab;
  /** Nyitott műszaki lehetőségek választása (data/choices.ts). */
  choices: Record<string, string>;
  /** Berendezés: termékhelyenként (FurnSpec.slot) a választott katalógusbútor (products/furniture.json); hiányában helyőrző. */
  furniturePicks: Record<string, string>;
  /** A J-javaslat (változat) kiválasztásakor a hozzá illő bútorok is betöltődnek (lib/furnitureSets.ts). */
  furnitureFollowsVariant: boolean;
  /** Az aktív aljavaslat (data/subVariants.ts, pl. 'j5-b'); null: az alapjavaslat. */
  activeSubId: string | null;
  /** Elhelyezett dekorelemek (minden helyiségben, a színváltozattól függetlenül). */
  decor: DecorItem[];
  /** Elhelyezés kattintással: új elem típusa vagy áthelyezendő elem; nem mentődik. */
  placing: { typeId?: string; moveId?: string } | null;
  /** A kijelölt dekorelem; nem mentődik. */
  selectedDecor: string | null;
  /** Elhelyezés közben az egér alatti leendő hely (halvány előnézet); nem mentődik. */
  decorPreview: { roomId: string; item: DecorItem } | null;
  /** Az egérrel húzott dekorelem (M + húzás); nem mentődik. */
  decorDrag: string | null;
  /** Az M billentyű nyomva: dekor mozgatása egérrel, a kamera ilyenkor nem forog; nem mentődik. */
  moveKey: boolean;
  /** Gyorsinfó (Alt nyomva tartva vagy I-vel rögzítve): az egér alatti elem leírása; nem mentődik. */
  inspect: { on: boolean; sticky: boolean; info: { title: string; lines: string[] } | null; x: number; y: number };
  /** Kameraváltási kérés: preset index vagy 'overview'. */
  camRequest: { key: string; n: number };
  /** Összehasonlító nézetben a két kamera szinkronja. */
  camSync: CamPose & { from: string; n: number };
  /** Bejárás (WASD) mód; nem mentődik. */
  walk: boolean;
  /** Teljes képernyős lap (Összevetés, Kimutatások); nem mentődik. */
  overlay: OverlayId | null;
  /** Szűkített lista az összevetéshez és a szavazáshoz (változatazonosítók). */
  shortlist: string[];
  /** Páros szavazatok név szerint: kulcs a két változat azonosítója ábécérendben, „a|b”; `w` a nyertes (vagy '=' döntetlen). */
  votes: Record<string, Record<string, { w: string; at: string }>>;

  setRoom(id: string): void;
  setViewMode(m: ViewMode): void;
  setWhole(on: boolean): void;
  setActive(id: string): void;
  updateVariant(id: string, fn: (v: Variant) => Variant): void;
  duplicateVariant(id: string): void;
  /** Új (saját) változat hozzáadása a lista végére, aktiválás nélkül. */
  addVariant(v: Variant): void;
  deleteVariant(id: string): void;
  replaceVariants(vs: Variant[]): void;
  applyScene(id: string): void;
  setLight(fn: (l: LightSettings) => LightSettings): void;
  setLayer(k: keyof Layers, v: boolean): void;
  requestCamera(key: string): void;
  publishCamera(pose: CamPose, from: string): void;
  setWalk(on: boolean): void;
  setActivePlan(id: string): void;
  updatePlan(id: string, fn: (p: LightPlan) => LightPlan): void;
  duplicatePlan(id: string): void;
  deletePlan(id: string): void;
  toggleLamp(key: string): void;
  setChoice(group: string, option: string): void;
  /** Bútortermék egy termékhelyre (undefined: vissza a helyőrzőre). */
  setFurniturePick(slot: string, id: string | undefined): void;
  /** Több termékhely egyszerre (pl. a javasolt bútorok betöltése). */
  setFurniturePicks(picks: Record<string, string>): void;
  /** Aljavaslat betöltése (bútorlehetőségek, termékek, dekor); null: vissza az alapjavaslatra. A saját dekor marad. */
  applySub(id: string | null): void;
  addDecor(item: DecorItem): void;
  updateDecor(id: string, patch: Partial<DecorItem>): void;
  removeDecor(id: string): void;
  setPlacing(p: State['placing']): void;
  selectDecor(id: string | null): void;
  setDecorPreview(p: State['decorPreview']): void;
  setDecorDrag(id: string | null): void;
  setMoveKey(on: boolean): void;
  setPlanFollowsVariant(on: boolean): void;
  setFurnitureFollowsVariant(on: boolean): void;
  setViewer(patch: Partial<Pick<State, 'viewerName' | 'details' | 'lowQuality' | 'productView' | 'photoTextures' | 'helpSeen' | 'sidebarTab' | 'theme'>>): void;
  /** A saját visszajelzés (viewerName néven) az adott változathoz. */
  setFeedback(variantId: string, patch: { fav?: boolean; note?: string }): void;
  /** Más konfigurációs fájljából a visszajelzések (és az ott létrehozott új változatok) átvétele. */
  mergeFeedback(data: unknown): string;
  setOverlay(o: OverlayId | null): void;
  setShortlist(ids: string[]): void;
  /** Saját szavazat egy párra (viewerName néven); null: a szavazat törlése. */
  vote(a: string, b: string, winner: string | null): void;
  setInspect(fn: (i: State['inspect']) => State['inspect']): void;
  /** Konfigurációs fájl betöltése; hibánál a hiba szövegét adja vissza. */
  loadConfig(data: unknown): string | null;
  /** Minden beállítás és változat vissza a kezdeti állapotra. */
  resetAll(): void;
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** A mentett (és alaphelyzetbe állítható) beállítások kezdeti értéke. */
function initialSettings() {
  return {
    roomId: ROOMS[0].id,
    viewMode: 'single' as ViewMode,
    whole: false,
    variants: clone(DEFAULT_VARIANTS),
    activeId: DEFAULT_VARIANTS[0].id,
    sceneId: SCENES[0].id,
    light: clone(SCENES[0].settings),
    layers: { status: false, zones: false, dims: false, doorsOpen: false, furniture: true, decor: false, electrical: false },
    lightPlans: clone(DEFAULT_LIGHT_PLANS),
    // az első javaslat saját világítása (ha van)
    activePlanId: DEFAULT_LIGHT_PLANS.find((p) => p.id === DEFAULT_VARIANTS[0].lightPlanId)?.id ?? DEFAULT_LIGHT_PLANS[0].id,
    lampsOff: {} as Record<string, boolean>,
    choices: { ...DEFAULT_CHOICES },
    furniturePicks: suggestFurniture(DEFAULT_VARIANTS[0]).picks,
    furnitureFollowsVariant: true,
    activeSubId: null as string | null,
    decor: [] as DecorItem[],
    planFollowsVariant: true,
    shortlist: [] as string[],
    votes: {} as State['votes'],
  };
}

/** A mentett állapot verziója (localStorage és konfigurációs fájl). */
export const STORE_VERSION = 21;

/** A v6-ban törölt alapváltozatok (halszálkás J3, J12; termék nélküli A/B/C koncepciók) és terveik. */
const REMOVED_VARIANTS = ['v-meleg', 'v-japandi', 'v-zsalya', 'j3-homok-agyag', 'j12-mediterran'];
const REMOVED_PLANS = ['lj3', 'lj12'];

const PERSISTED_KEYS = [
  'roomId',
  'viewMode',
  'whole',
  'variants',
  'activeId',
  'sceneId',
  'light',
  'layers',
  'lightPlans',
  'activePlanId',
  'lampsOff',
  'choices',
  'furniturePicks',
  'furnitureFollowsVariant',
  'activeSubId',
  'decor',
  'planFollowsVariant',
  'shortlist',
  'votes',
] as const;
type Persisted = Pick<State, (typeof PERSISTED_KEYS)[number]>;

function pickPersisted(s: State): Persisted {
  return Object.fromEntries(PERSISTED_KEYS.map((k) => [k, s[k]])) as Persisted;
}

/** A böngészőben megmaradó állapot: a konfiguráció + a néző-szintű beállítások. */
const LOCAL_KEYS = [...PERSISTED_KEYS, 'viewerName', 'details', 'lowQuality', 'productView', 'photoTextures', 'helpSeen', 'sidebarTab', 'theme'] as const;
function pickLocal(s: State) {
  return Object.fromEntries(LOCAL_KEYS.map((k) => [k, s[k]]));
}

/** Telefon / tablet: durva mutató vagy keskeny képernyő – ilyenkor alapból könnyített megjelenítés. */
export function smallDevice() {
  try {
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;
  } catch {
    return false;
  }
}

// v2: a javasolt (katalógustermékes) változatok hozzáadása a már mentett változatokhoz
// v3: a J-javaslatok ajtóval és függönnyel bővültek – a mentett J-változatok helyére a frissek kerülnek
// v4: világítási tervek – a hiányzó alapértelmezett tervek hozzáadása
// v5: a J-javaslatok saját világítási tervei (lj1–lj18) és a változatok hivatkozása rájuk
// v6: a halszálkás J3 és J12, valamint az A/B/C koncepciópéldák törlése (a többi J száma marad)
// v7: berendezési javaslat (layers.furniture, alapból be; furniturePicks: választott bútortermékek, alapból üres);
//     a nappali étkező-függesztéke az asztal fölé (z 1700 → 2050), az állólámpa a kanapé erkély felőli végéhez
//     (z 3800 → 7100) – a tervekben ott, ahol még a régi helyőrzőn áll
// v8: dekorelemek (decor, layers.decor – alapból rejtve)
// v9: a változathoz illő bútorok (furnitureFollowsVariant, alapból be); üres választásnál az aktív változat bútorai
// v10: aljavaslatok (activeSubId, alapból nincs); a dekorelem `origin` mezője jelöli az aljavaslatból betöltöttet
// v11: átszámozás (scripts/gen/numbering.py: elöl a kiemelt, aljavaslatos javaslatok). Az azonosítók maradnak; a mentett
//      J-változatok és -tervek (és másolataik) neve az új számot kapja, ha még a régi „Jn – cím” kezdetű; a J-változatok
//      leírása a friss; a sorrend az alapé, a saját változatok és tervek a végén
// v12: az A/B összehasonlítás (két változat) helyett a két nézet ugyanarról (fényjelenet és termékhű nézet): a
//      `compareId` törlődik, a `viewMode` 'compare' értéke 'split' lesz
// v13: katalógusszín-javítás a termékfotó alapján (DOOR_HEX_FIXES): a mentett változat ajtószíne az újra, ha a
//      változat ezt az ajtóterméket használja és a színe még a régi katalógusszín (kézi szín nem változik)
// v14: Villamosság réteg (layers.electrical – alapból rejtve)
// v15: JR-javaslatok (meglévő laminált; jr1–jr5, terveik ljr1–ljr5) a mentett változatok és tervek végére; a változat
//      járólapos zónája (`hallFloor`) és saját lehetőségei (`choices`) új, nem kötelező mezők
// v16: JF-javaslatok (fekete részletek; jf1–jf6, terveik ljf1–ljf6) a mentett változatok és tervek végére
// v21: összevetés és szavazás (2026-12-21): szűkített lista (`shortlist`) és páros szavazatok (`votes`), alapból üresek;
//      a dekorelem egyedi színe (`color`) és a változat Wada-palettája (`wada`) új, nem kötelező mezők
// v20: stílusvonalak (2026-11-26): új javaslatok – JF7–JF12, JS1–JS5, JM1–JM4, JP1–JP5 – és terveik a mentett változatok
//      és tervek végére (a választó csoportjai a VARIANT_GROUPS-ból jönnek, a tárolt formát nem érintik)
// v19: a nappali kanapéja alapból L alakú (user, 2026-11-26): a mentett „egyenes” (a korábbi alapérték) „chaise” lesz
// v18: színtéma (theme: system | light | dark, néző-szintű; alapból a rendszer beállítása). Nincs átalakítás: a hiányzó
//      kulcs az alapértéket kapja, a konfigurációs fájl betöltése pedig nem írja felül (a téma nem része a fájlnak)
// v17: új kezelőfelület – az oldalsáv fülei feladat szerint (surfaces, light, furnish, more); a régi fül értéke átfordul
const DOOR_HEX_FIXES: { product: string; from: string; to: string }[] = [{ product: 'door-ajtomester-charleston-tolgy', from: '#A18069', to: '#937159' }];
const MOVED_FIXTURES: { id: string; from: [number, number]; to: [number, number] }[] = [
  { id: 'etk', from: [1720, 1700], to: [1720, 2050] },
  { id: 'allo', from: [300, 3800], to: [300, 7100] },
];
/** v11: a régi „Jn – cím” névkezdet új számra; az alapelemek régi száma az azonosítóban (j5-melyzold, lj5). */
function renumber<T extends { id: string; name: string }>(items: T[], defaults: T[], oldNum: (id: string) => string | undefined): T[] {
  const map = defaults.flatMap((d) => {
    const old = oldNum(d.id);
    const [now, ...title] = d.name.split(' – ');
    return old && title.length ? [{ from: `J${old} – ${title.join(' – ')}`, old: `J${old}`, now }] : [];
  });
  const order = new Map(defaults.map((d, i) => [d.id, i]));
  return items
    .map((x) => {
      const m = map.find((m) => x.name.startsWith(m.from));
      return m ? { ...x, name: m.now + x.name.slice(m.old.length) } : x;
    })
    .sort((a, b) => (order.get(a.id) ?? 1e4) - (order.get(b.id) ?? 1e4));
}

function migrateState(persisted: unknown, version: number) {
  const s = persisted as {
    variants?: Variant[];
    lightPlans?: LightPlan[];
    layers?: Partial<Layers>;
    decor?: DecorItem[];
    activeId?: string;
    furniturePicks?: Record<string, string>;
    furnitureFollowsVariant?: boolean;
    activeSubId?: string | null;
    shortlist?: string[];
    votes?: Record<string, Record<string, { w: string; at: string }>>;
  };
  if (version < 3 && s.variants) {
    const fresh = new Map(DEFAULT_VARIANTS.filter((v) => v.id.startsWith('j')).map((v) => [v.id, v]));
    s.variants = s.variants.map((v) => (fresh.has(v.id) ? clone(fresh.get(v.id)!) : v));
    const have = new Set(s.variants.map((v) => v.id));
    s.variants = [...s.variants, ...clone(DEFAULT_VARIANTS.filter((v) => !have.has(v.id)))];
  }
  if (version < 5 && s.variants) {
    const byId = new Map(DEFAULT_VARIANTS.map((v) => [v.id, v]));
    s.variants = s.variants.map((v) => (byId.get(v.id)?.lightPlanId && !v.lightPlanId ? { ...v, lightPlanId: byId.get(v.id)!.lightPlanId } : v));
  }
  if (version < 5 && s.lightPlans) {
    const have = new Set(s.lightPlans.map((p) => p.id));
    s.lightPlans = [...s.lightPlans, ...clone(DEFAULT_LIGHT_PLANS.filter((p) => !have.has(p.id)))];
  }
  if (version < 6) {
    const st = s as { variants?: Variant[]; lightPlans?: LightPlan[]; activeId?: string; compareId?: string; activePlanId?: string };
    if (st.variants) {
      const left = st.variants.filter((v) => !REMOVED_VARIANTS.includes(v.id));
      st.variants = left.length ? left : clone(DEFAULT_VARIANTS);
      if (!st.variants.some((v) => v.id === st.activeId)) st.activeId = st.variants[0].id;
      if (!st.variants.some((v) => v.id === st.compareId)) st.compareId = st.variants[Math.min(1, st.variants.length - 1)].id;
    }
    if (st.lightPlans) {
      st.lightPlans = st.lightPlans.filter((p) => !REMOVED_PLANS.includes(p.id));
      if (!st.lightPlans.some((p) => p.id === st.activePlanId)) st.activePlanId = st.lightPlans[0]?.id;
    }
  }
  if (version < 7) {
    if (s.layers && s.layers.furniture === undefined) s.layers = { ...s.layers, furniture: true };
    for (const p of s.lightPlans ?? [])
      for (const f of p.rooms.nappali ?? []) {
        const m = MOVED_FIXTURES.find((m) => m.id === f.id && m.from[0] === f.x && m.from[1] === f.z);
        if (m) [f.x, f.z] = m.to;
      }
  }
  if (version < 8) {
    if (s.layers && s.layers.decor === undefined) s.layers = { ...s.layers, decor: false };
    s.decor = s.decor ?? [];
  }
  if (version < 9) {
    s.furnitureFollowsVariant = s.furnitureFollowsVariant ?? true;
    const v = s.variants?.find((x) => x.id === s.activeId) ?? s.variants?.[0];
    if (v && !Object.keys(s.furniturePicks ?? {}).length) s.furniturePicks = suggestFurniture(v).picks;
  }
  if (version < 10) s.activeSubId = s.activeSubId ?? null;
  if (version < 11) {
    if (s.variants) {
      const fresh = new Map(DEFAULT_VARIANTS.map((v) => [v.id, v]));
      s.variants = renumber(s.variants, DEFAULT_VARIANTS, (id) => id.match(/^j(\d+)-/)?.[1]).map((v) => (fresh.has(v.id) ? { ...v, note: fresh.get(v.id)!.note } : v));
    }
    if (s.lightPlans) s.lightPlans = renumber(s.lightPlans, DEFAULT_LIGHT_PLANS, (id) => id.match(/^lj(\d+)$/)?.[1]);
  }
  if (version < 12) {
    const st = s as { compareId?: string; viewMode?: string };
    delete st.compareId;
    if (st.viewMode === 'compare') st.viewMode = 'split';
  }
  if (version < 13 && s.variants) {
    s.variants = s.variants.map((v) => {
      const fix = DOOR_HEX_FIXES.find((f) => f.product === v.products?.door && f.from.toLowerCase() === v.door.toLowerCase());
      return fix ? { ...v, door: fix.to } : v;
    });
  }
  if (version < 14 && s.layers && s.layers.electrical === undefined) s.layers = { ...s.layers, electrical: false };
  if (version < 15) {
    if (s.variants) {
      const have = new Set(s.variants.map((v) => v.id));
      s.variants = [...s.variants, ...clone(DEFAULT_VARIANTS.filter((v) => v.id.startsWith('jr') && !have.has(v.id)))];
    }
    if (s.lightPlans) {
      const have = new Set(s.lightPlans.map((p) => p.id));
      s.lightPlans = [...s.lightPlans, ...clone(DEFAULT_LIGHT_PLANS.filter((p) => p.id.startsWith('ljr') && !have.has(p.id)))];
    }
  }
  if (version < 16) {
    if (s.variants) {
      const have = new Set(s.variants.map((v) => v.id));
      s.variants = [...s.variants, ...clone(DEFAULT_VARIANTS.filter((v) => v.id.startsWith('jf') && !have.has(v.id)))];
    }
    if (s.lightPlans) {
      const have = new Set(s.lightPlans.map((p) => p.id));
      s.lightPlans = [...s.lightPlans, ...clone(DEFAULT_LIGHT_PLANS.filter((p) => p.id.startsWith('ljf') && !have.has(p.id)))];
    }
  }
  if (version < 21) {
    if (!Array.isArray(s.shortlist)) s.shortlist = [];
    if (!s.votes || typeof s.votes !== 'object') s.votes = {};
  }
  if (version < 20) {
    const NEW_V = /^(jf(7|8|9|10|11|12)|js\d+|jm\d+|jp\d+)-/;
    const NEW_P = /^l(jf(7|8|9|10|11|12)|js\d+|jm\d+|jp\d+)$/;
    if (s.variants) {
      const have = new Set(s.variants.map((v) => v.id));
      s.variants = [...s.variants, ...clone(DEFAULT_VARIANTS.filter((v) => NEW_V.test(v.id) && !have.has(v.id)))];
    }
    if (s.lightPlans) {
      const have = new Set(s.lightPlans.map((p) => p.id));
      s.lightPlans = [...s.lightPlans, ...clone(DEFAULT_LIGHT_PLANS.filter((p) => NEW_P.test(p.id) && !have.has(p.id)))];
    }
  }
  if (version < 19) {
    // a korábbi alapérték nem különböztethető meg a tudatos választástól – a kérés szerint mindkettő az új alapra vált
    const st = s as { choices?: Record<string, string> };
    if (st.choices?.['nappali-kanape'] === 'egyenes') st.choices = { ...st.choices, 'nappali-kanape': 'chaise' };
  }
  if (version < 17) {
    // Nézet → eszköztár, Javaslat → fejléc (a bútoros része a Berendezés fülre), Anyagok → Felületek
    const st = s as { sidebarTab?: string };
    const map: Record<string, SidebarTab> = { view: 'surfaces', variant: 'surfaces', materials: 'surfaces', light: 'light', more: 'more' };
    if (st.sidebarTab !== undefined) st.sidebarTab = map[st.sidebarTab] ?? 'surfaces';
  }

  return s;
}

/** Konfigurációs fájl: a teljes mentett beállítás, hogy máshol (vagy később) visszatölthető legyen. */
export interface ConfigFile {
  app: 'lakas-3d';
  version: number;
  savedAt: string;
  state: Persisted;
}

export function configSnapshot(): ConfigFile {
  return { app: 'lakas-3d', version: STORE_VERSION, savedAt: new Date().toISOString(), state: clone(pickPersisted(useStore.getState())) };
}

export const isConfigFile = (d: unknown): d is ConfigFile =>
  !!d && typeof d === 'object' && (d as ConfigFile).app === 'lakas-3d' && typeof (d as ConfigFile).version === 'number' && !!(d as ConfigFile).state;

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initialSettings(),
      camRequest: { key: '0', n: 0 },
      camSync: { pos: [0, 0, 0], target: [0, 0, 0], from: '', n: 0 },
      walk: false,
      overlay: null,
      placing: null,
      selectedDecor: null,
      decorPreview: null,
      decorDrag: null,
      moveKey: false,
      inspect: { on: false, sticky: false, info: null, x: 0, y: 0 },
      viewerName: '',
      details: false,
      lowQuality: smallDevice(),
      productView: false,
      photoTextures: true,
      theme: 'system',
      helpSeen: false,
      sidebarTab: 'surfaces',

      setRoom: (id) => set((s) => ({ roomId: id, camRequest: { key: '0', n: s.camRequest.n + 1 } })),
      setViewMode: (m) => set({ viewMode: m }),
      setWhole: (on) => set((s) => ({ whole: on, camRequest: { key: on ? 'overview' : '0', n: s.camRequest.n + 1 } })),
      setActive: (id) =>
        set((s) => {
          const v = s.variants.find((x) => x.id === id);
          const plan = v?.lightPlanId;
          const follow = s.planFollowsVariant && plan && s.lightPlans.some((p) => p.id === plan);
          // az aljavaslat a saját J-javaslatához tartozik: váltáskor a lehetőségei és a dekorja kikerül
          const leave = s.activeSubId ? { activeSubId: null, choices: subChoices(s.choices, null), decor: s.decor.filter((d) => !isSubDecor(d)), selectedDecor: null } : {};
          // a változat saját lehetőségei (pl. JR: meglévő ágy és asztal); az előző változatéi az alapértékre állnak vissza
          const prev = s.variants.find((x) => x.id === s.activeId);
          const choices = { ...(leave.choices ?? s.choices) };
          for (const k of Object.keys(prev?.choices ?? {})) choices[k] = DEFAULT_CHOICES[k];
          Object.assign(choices, v?.choices ?? {});
          return {
            activeId: id,
            ...(follow ? { activePlanId: plan, lampsOff: {} } : {}),
            ...(s.furnitureFollowsVariant && v ? { furniturePicks: suggestFurniture(v).picks } : {}),
            ...leave,
            choices,
          };
        }),
      updateVariant: (id, fn) => set((s) => ({ variants: s.variants.map((v) => (v.id === id ? fn(clone(v)) : v)) })),
      duplicateVariant: (id) => {
        const src = get().variants.find((v) => v.id === id);
        if (!src) return;
        const copy = { ...clone(src), id: `v-${Date.now().toString(36)}`, name: `${src.name} (másolat)` };
        set((s) => ({ variants: [...s.variants, copy], activeId: copy.id }));
      },
      addVariant: (v) => set((s) => ({ variants: [...s.variants, v] })),
      deleteVariant: (id) =>
        set((s) => {
          if (s.variants.length <= 1) return s;
          const variants = s.variants.filter((v) => v.id !== id);
          return {
            variants,
            activeId: s.activeId === id ? variants[0].id : s.activeId,
          };
        }),
      replaceVariants: (vs) => set({ variants: vs, activeId: vs[0].id }),
      applyScene: (id) => {
        const sc = SCENES.find((x) => x.id === id);
        if (sc) set((s) => ({ sceneId: id, light: { ...clone(sc.settings), ev: s.light.ev } }));
      },
      setLight: (fn) => set((s) => ({ light: fn(clone(s.light)), sceneId: '' })),
      setLayer: (k, v) => set((s) => ({ layers: { ...s.layers, [k]: v } })),
      requestCamera: (key) => set((s) => ({ camRequest: { key, n: s.camRequest.n + 1 } })),
      publishCamera: (pose, from) => set((s) => ({ camSync: { ...pose, from, n: s.camSync.n + 1 } })),
      setWalk: (on) => set({ walk: on }),
      setActivePlan: (id) => set({ activePlanId: id, lampsOff: {} }),
      updatePlan: (id, fn) => set((s) => ({ lightPlans: s.lightPlans.map((p) => (p.id === id ? fn(clone(p)) : p)) })),
      duplicatePlan: (id) => {
        const src = get().lightPlans.find((p) => p.id === id);
        if (!src) return;
        const copy = { ...clone(src), id: `l-${Date.now().toString(36)}`, name: `${src.name} (másolat)` };
        set((s) => ({ lightPlans: [...s.lightPlans, copy], activePlanId: copy.id }));
      },
      deletePlan: (id) =>
        set((s) => {
          if (s.lightPlans.length <= 1) return s;
          const lightPlans = s.lightPlans.filter((p) => p.id !== id);
          return { lightPlans, activePlanId: s.activePlanId === id ? lightPlans[0].id : s.activePlanId };
        }),
      toggleLamp: (key) => set((s) => ({ lampsOff: { ...s.lampsOff, [key]: !s.lampsOff[key] } })),
      setChoice: (group, option) => set((s) => ({ choices: { ...s.choices, [group]: option } })),
      setFurniturePick: (slot, id) =>
        set((s) => {
          const furniturePicks = { ...s.furniturePicks };
          if (id) furniturePicks[slot] = id;
          else delete furniturePicks[slot];
          return { furniturePicks };
        }),
      setFurniturePicks: (picks) => set({ furniturePicks: { ...picks } }),
      applySub: (id) =>
        set((s) => {
          const sub = findSubVariant(id);
          const v = s.variants.find((x) => x.id === (sub?.parent ?? s.activeId)) ?? s.variants[0];
          const choices = subChoices(s.choices, sub);
          const furniturePicks = sub ? subPicks(v, sub) : s.furnitureFollowsVariant ? suggestFurniture(v).picks : s.furniturePicks;
          const own = s.decor.filter((d) => !isSubDecor(d));
          return {
            activeSubId: sub?.id ?? null,
            choices,
            furniturePicks,
            decor: sub ? [...own, ...subDecor(v, sub, choices, furniturePicks)] : own,
            selectedDecor: null,
            ...(sub ? { layers: { ...s.layers, furniture: true, decor: true } } : {}),
          };
        }),
      addDecor: (item) => set((s) => ({ decor: [...s.decor, item], selectedDecor: item.id, layers: { ...s.layers, decor: true } })),
      updateDecor: (id, patch) => set((s) => ({ decor: s.decor.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),
      removeDecor: (id) => set((s) => ({ decor: s.decor.filter((d) => d.id !== id), selectedDecor: s.selectedDecor === id ? null : s.selectedDecor })),
      setPlacing: (p) => set((s) => ({ placing: p, decorPreview: null, layers: p ? { ...s.layers, decor: true } : s.layers })),
      selectDecor: (id) => set({ selectedDecor: id }),
      setDecorPreview: (p) => set({ decorPreview: p }),
      setDecorDrag: (id) => set({ decorDrag: id }),
      setMoveKey: (on) => set({ moveKey: on }),
      setPlanFollowsVariant: (on) => set({ planFollowsVariant: on }),
      setFurnitureFollowsVariant: (on) => set({ furnitureFollowsVariant: on }),
      setViewer: (patch) => set(patch),
      setFeedback: (variantId, patch) =>
        set((s) => {
          const name = s.viewerName.trim() || 'én';
          return {
            variants: s.variants.map((v) => {
              if (v.id !== variantId) return v;
              const fb = { ...(v.feedback ?? {}) };
              const next = { ...(fb[name] ?? {}), ...patch, at: new Date().toISOString().slice(0, 10) };
              if (!next.fav && !next.note) delete fb[name];
              else fb[name] = next;
              return { ...v, feedback: fb };
            }),
          };
        }),
      mergeFeedback: (data) => {
        if (!isConfigFile(data)) return 'A fájl nem a Lakás 3D konfigurációs fájlja.';
        const theirs = (migrateState(clone(data.state), data.version) as Partial<Persisted>).variants ?? [];
        let notes = 0;
        let added = 0;
        let votes = 0;
        const theirVotes = (migrateState(clone(data.state), data.version) as Partial<Persisted>).votes ?? {};
        set((s) => {
          const mine = new Map(s.variants.map((v) => [v.id, v]));
          for (const t of theirs) {
            const m = mine.get(t.id);
            if (!m) {
              // a másik gépen létrehozott (pl. másolt, átszínezett) változat
              mine.set(t.id, clone(t));
              added++;
              continue;
            }
            if (!t.feedback) continue;
            const fb = { ...(m.feedback ?? {}) };
            for (const [who, f] of Object.entries(t.feedback)) {
              if (!fb[who] || (f.at ?? '') >= (fb[who].at ?? '')) fb[who] = f;
              notes++;
            }
            mine.set(t.id, { ...m, feedback: fb });
          }
          const vs = clone(s.votes);
          for (const [who, pairs] of Object.entries(theirVotes)) {
            const cur = (vs[who] = vs[who] ?? {});
            for (const [k, x] of Object.entries(pairs)) {
              if (!cur[k] || x.at >= cur[k].at) cur[k] = x;
              votes++;
            }
          }
          return { variants: [...mine.values()], votes: vs };
        });
        return `${notes} visszajelzés${votes ? `, ${votes} páros szavazat` : ''}${added ? ` és ${added} új változat` : ''} átvéve.`;
      },
      loadConfig: (data) => {
        if (!isConfigFile(data)) return 'A fájl nem a Lakás 3D konfigurációs fájlja.';
        if (data.version > STORE_VERSION) return 'A fájl a program újabb változatával készült – frissítsd az oldalt.';
        const st = migrateState(clone(data.state), data.version) as Partial<Persisted>;
        if (!Array.isArray(st.variants) || !st.variants.length || !st.variants.every((v) => v && v.id && v.name && v.floor)) return 'A fájlban nincs érvényes változatlista.';
        const merged = { ...initialSettings(), ...st };
        if (!merged.variants.some((v) => v.id === merged.activeId)) merged.activeId = merged.variants[0].id;
        if (merged.viewMode !== 'single' && merged.viewMode !== 'split') merged.viewMode = 'single';
        if (!merged.lightPlans.some((p) => p.id === merged.activePlanId)) merged.activePlanId = merged.lightPlans[0].id;
        if (!ROOMS.some((r) => r.id === merged.roomId)) merged.roomId = ROOMS[0].id;
        set((s) => ({ ...merged, walk: false, camRequest: { key: merged.whole ? 'overview' : '0', n: s.camRequest.n + 1 } }));
        return null;
      },
      setOverlay: (o) => set({ overlay: o, walk: false }),
      setShortlist: (ids) => set({ shortlist: [...new Set(ids)] }),
      vote: (a, b, winner) =>
        set((s) => {
          const name = s.viewerName.trim() || 'én';
          const k = [a, b].sort().join('|');
          const mine = { ...(s.votes[name] ?? {}) };
          if (winner === null) delete mine[k];
          else mine[k] = { w: winner, at: new Date().toISOString() };
          return { votes: { ...s.votes, [name]: mine } };
        }),
      setInspect: (fn) => set((s) => ({ inspect: fn(s.inspect) })),
      resetAll: () => set((s) => ({ ...initialSettings(), walk: false, camRequest: { key: '0', n: s.camRequest.n + 1 } })),
    }),
    {
      name: 'lakas-3d',
      version: STORE_VERSION,
      storage: createJSONStorage(() => localStorage),
      // a verziók és a migráció leírása: migrateState
      migrate: (persisted, version) => migrateState(persisted, version) as State,
      partialize: pickLocal,
    },
  ),
);

export function useActivePlan(): LightPlan | undefined {
  return useStore((s) => s.lightPlans.find((p) => p.id === s.activePlanId) ?? s.lightPlans[0]);
}

export function useVariant(id: string): Variant {
  return useStore((s) => s.variants.find((v) => v.id === id) ?? s.variants[0]);
}
