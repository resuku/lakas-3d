import { CURTAIN_PRODUCTS, DOOR_PRODUCTS, FLOOR_PRODUCTS, PAINT_PRODUCTS, WALL_PANELS, findCurtain, findDoor, findFloor, findPaint } from '../data/products';
import { DEFAULT_VARIANTS, VARIANT_GROUPS } from '../data/variants';
import wadaData from '../data/wada.json';
import type { ColorSource, CurtainProduct, DoorProduct, FloorProduct, HandleFinish, PaintProduct, Variant } from '../model/types';
import { toLch } from './furnitureFit';

// Hozzáillő változat (2026-11-26, user): a változat bepipált elemei megmaradnak, a többi elemhez a generátor valós
// katalógusterméket választ. Források:
//  1. minta: a beépített javaslatok (DEFAULT_VARIANTS) közül az, amelyik a megtartott elemekhez a legjobban illik
//     (kis eltérésnél a kiinduló változathoz is közel áll, nagynál attól távol) – a szabad elemek célszíne a mintáé;
//  2. Wada-paletta (2026-12-21, választható): Sanzo Wada „A Dictionary of Color Combinations” egy kombinációja adja a
//     fal, a kiemelés, a függöny és a textil célszínét, felületenként tompítva; a padló, az ajtó, a kilincs, a szegély, a
//     járólap és a világítás ilyenkor is a beépített mintából jön (a könyvben alig van fa- és ajtószín);
//  3. arányszabályok (lent): pontlevonás és figyelmeztetés, nem tiltás.
// Színtér: OKLab (ΔE ≈ 0,02 alig látható különbség). Gépi összeállítás, nem lakberendezői javaslat.

export type RemixKey = 'wall' | 'accents' | 'floor' | 'hall' | 'door' | 'handle' | 'skirting' | 'curtain' | 'light';
export type RemixLevel = 'small' | 'medium' | 'large';
export type RemixSource = 'variants' | 'wada';

export const REMIX_LEVELS: { v: RemixLevel; label: string; hint: string }[] = [
  { v: 'small', label: 'kicsi', hint: 'rokon árnyalatok, más termékek; a kiinduló változat hangulata marad' },
  { v: 'medium', label: 'közepes', hint: 'a megtartott elemekhez illő javaslatok irányai' },
  { v: 'large', label: 'nagy', hint: 'új színirány: a szabad elemek érezhetően eltérnek a mostanitól' },
];

type Lab = [number, number, number];
const labCache = new Map<string, Lab>();
function lab(hex: string): Lab {
  let r = labCache.get(hex);
  if (!r) {
    const c = toLch(hex);
    const rad = (c.h * Math.PI) / 180;
    r = [c.L, c.C * Math.cos(rad), c.C * Math.sin(rad)];
    labCache.set(hex, r);
  }
  return r;
}
const dE = (x: string, y: string) => {
  const a = lab(x);
  const b = lab(y);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};
const L = (hex: string) => lab(hex)[0];
const C = (hex: string) => Math.hypot(lab(hex)[1], lab(hex)[2]);
/** OKLab b (sárga +, kék −): az alaptónus egyszerű mértéke. */
const B = (hex: string) => lab(hex)[2];
const hue = (hex: string) => toLch(hex).h;

/** OKLCh → sRGB hex; a színtéren kívüli színnél a krómát csökkenti, amíg belefér. */
function oklchHex(Lv: number, Cv: number, h: number): string {
  const rad = (h * Math.PI) / 180;
  for (let c = Cv; ; c *= 0.9) {
    const a = c * Math.cos(rad);
    const b = c * Math.sin(rad);
    const l = (Lv + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (Lv - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (Lv - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c > 0.002 && lin.some((x) => x < -0.001 || x > 1.001)) continue;
    return (
      '#' +
      lin
        .map((x) => {
          const v = Math.min(Math.max(x, 0), 1);
          const g = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
          return Math.round(g * 255)
            .toString(16)
            .padStart(2, '0');
        })
        .join('')
        .toUpperCase()
    );
  }
}

/** Determinisztikus véletlen (mulberry32) – ugyanaz a mag ugyanazokat a jelölteket adja. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Arányszabályok (felülvizsgálva 2026-12-21, user)
//
// Ajánlások, nem tiltások: a jelölt pontlevonást, a nagyobb eltérés figyelmeztetést kap. Kétféle szabály van:
//  - tartomány: a beépített javaslatokban előforduló érték (min–max). Ezek a saját javaslatainkból tanulnak, tehát a
//    „hasonlít-e az eddigiekre” kérdésre felelnek, nem lakberendezési alapelvek. A túllépést a szabály saját tűrése méri
//    (látható különbséghez kötve): a tartomány szélessége szerinti mérés a keskeny tartományú szabályt (pl. a fal
//    telítettségét) sokszorosan büntette;
//  - alapelv: rögzített küszöbök – fa a fán „majdnem egyezik” (ajtó–padló, falpanel–padló), alaptónus-ütközés (fal–padló,
//    járólap–padló), túl sok erős szín, járólap (ehhez kevés,
//    9 javaslat van, ezért nem tartományból tanul), és a fal meleg iránya (a user ízlése; csak valóban színes falra).
// Egy szabály több előfordulása (pl. két kiemelt fal) átlagolódik, nem adódik össze.
// Kimaradt: az ajtó és a padló világosságkülönbsége (a fekete és a fehér ajtó miatt a tartomány szinte mindent lefedett).

/** Egy változat színei; a fa falpanel (`woods`) külön, nem kiemelő festék. */
interface Colors {
  wall?: string;
  accents?: string[];
  woods?: string[];
  floor?: string;
  hall?: string;
  door?: string;
  curtain?: string;
  sheer?: string;
}

const colorsOf = (v: Variant): Colors => ({
  wall: v.wall,
  accents: Object.entries(v.accents)
    .filter(([k]) => !v.accentWood?.includes(k))
    .map(([, h]) => h),
  woods: Object.entries(v.accents)
    .filter(([k]) => v.accentWood?.includes(k))
    .map(([, h]) => h),
  floor: v.floor.tone,
  hall: v.hallFloor?.tone,
  door: v.door,
  curtain: v.curtain.on ? v.curtain.color : undefined,
  sheer: v.curtain.on ? v.curtain.sheerLayer : undefined,
});

interface RangeRule {
  id: string;
  get: (c: Colors) => number[];
  /** Melyik irányú túllépés számít. */
  side: 'both' | 'low' | 'high';
  /** A túllépés egysége (OKLab): ennyi túllépés = 1 pont. */
  tol: number;
  /** Rögzített tartomány a tanult helyett. */
  fixed?: [number, number];
  text: [string, string];
}

const one = (x: string | undefined, f: (h: string) => number) => (x ? [f(x)] : []);
const RANGE_RULES: RangeRule[] = [
  { id: 'wallL', get: (c) => one(c.wall, L), side: 'both', tol: 0.04, text: ['a falszín sötétebb, mint bármelyik javaslatban', 'a falszín világosabb, mint bármelyik javaslatban'] },
  { id: 'wallC', get: (c) => one(c.wall, C), side: 'high', tol: 0.015, text: ['', 'a falszín telítettebb a javaslatokénál'] },
  {
    id: 'floorWallL',
    get: (c) => (c.wall && c.floor ? [L(c.floor) - L(c.wall)] : []),
    side: 'both',
    tol: 0.05,
    text: ['a padló sokkal sötétebb a falnál, mint a javaslatokban', 'a padló és a fal világossága szokatlanul közel van'],
  },
  { id: 'accentL', get: (c) => (c.accents ?? []).map(L), side: 'both', tol: 0.05, text: ['a kiemelt fal sötétebb a javaslatokénál', 'a kiemelt fal világosabb a javaslatokénál'] },
  { id: 'accentC', get: (c) => (c.accents ?? []).map(C), side: 'high', tol: 0.02, text: ['', 'a kiemelt fal élénkebb a javaslatokénál'] },
  {
    id: 'accentWallDE',
    get: (c) => (c.wall ? (c.accents ?? []).map((a) => dE(a, c.wall!)) : []),
    side: 'both',
    tol: 0.03,
    text: ['a kiemelt fal alig tér el a faltól', 'a kiemelt fal erősebb kontraszt a szokásosnál'],
  },
  { id: 'doorC', get: (c) => one(c.door, C), side: 'high', tol: 0.02, text: ['', 'az ajtó színe telítettebb a javaslatokénál'] },
  { id: 'curtainL', get: (c) => one(c.curtain, L), side: 'both', tol: 0.05, text: ['a függöny sötétebb a javaslatokénál', 'a függöny világosabb a javaslatokénál'] },
  { id: 'curtainC', get: (c) => one(c.curtain, C), side: 'high', tol: 0.02, text: ['', 'a függöny élénkebb a javaslatokénál'] },
  {
    id: 'curtainWallDE',
    get: (c) => (c.curtain && c.wall ? [dE(c.curtain, c.wall)] : []),
    side: 'high',
    tol: 0.04,
    text: ['', 'a függöny jobban elüt a faltól, mint a javaslatokban'],
  },
  { id: 'sheerL', get: (c) => one(c.sheer, L), side: 'low', tol: 0.04, text: ['a fátyol sötétebb a szokásosnál', ''] },
  { id: 'sheerC', get: (c) => one(c.sheer, C), side: 'high', tol: 0.015, text: ['', 'a fátyol színesebb a szokásosnál'] },
  // járólap: rögzített keret (a sötét palaszürkétől a világos bézsig; a cotto terrakottát még beengedi)
  { id: 'hallL', get: (c) => one(c.hall, L), side: 'both', tol: 0.05, fixed: [0.38, 0.92], text: ['a járólap nagyon sötét', 'a járólap nagyon világos (koszlátszó)'] },
  { id: 'hallC', get: (c) => one(c.hall, C), side: 'high', tol: 0.02, fixed: [0, 0.11], text: ['', 'a járólap színe élénk'] },
];

let ranges: Map<string, [number, number]> | null = null;
function corpusRanges() {
  if (ranges) return ranges;
  ranges = new Map();
  for (const r of RANGE_RULES) {
    if (r.fixed) {
      ranges.set(r.id, r.fixed);
      continue;
    }
    const xs = DEFAULT_VARIANTS.flatMap((v) => r.get(colorsOf(v)));
    ranges.set(r.id, [Math.min(...xs), Math.max(...xs)]);
  }
  return ranges;
}

interface Issue {
  id: string;
  p: number;
  text: string;
}

// fa: barnás-sárgás árnyalat, észrevehető krómával (mint a furnitureFit.ts isWood-ja)
const woody = (hex: string) => C(hex) > 0.03 && hue(hex) >= 35 && hue(hex) <= 95;

/** „Majdnem egyezik”: 0,025–0,055 között teljes pont, 0,015 és 0,065 felé elhalványul; alatta egyezés, fölötte kontraszt. */
function nearMiss(d: number): number {
  if (d <= 0.015 || d >= 0.065) return 0;
  if (d < 0.025) return (d - 0.015) / 0.01;
  if (d > 0.055) return (0.065 - d) / 0.01;
  return 1;
}

/** Alaptónus-ütközés: az egyik egyértelműen meleg (b ≥ 0,015), a másik kékes-hideg (b < −0,003). */
function undertone(x: string, y: string): number {
  const [w, k] = B(x) >= B(y) ? [x, y] : [y, x];
  return B(w) >= 0.015 && B(k) < -0.003 ? Math.min(2, 0.5 + (-0.003 - B(k)) / 0.01) : 0;
}

const WARM_HUE: [number, number] = [35, 115];
function hueGap(h: number): number {
  if (h >= WARM_HUE[0] && h <= WARM_HUE[1]) return 0;
  return Math.min(Math.abs(h - WARM_HUE[0]), 360 - Math.abs(h - WARM_HUE[0]), Math.abs(h - WARM_HUE[1]), 360 - Math.abs(h - WARM_HUE[1]));
}
const hueWord = (h: number) => (h > WARM_HUE[1] && h < 170 ? 'zöldes' : h >= 170 && h < 300 ? 'hideg, kékes' : 'rózsás-lilás');

function principleIssues(c: Colors): Issue[] {
  const out: Issue[] = [];
  // a fal meleg iránya: csak a valóban színes falra (a tiszta fehér és a semleges szürke nem számít)
  if (c.wall && C(c.wall) >= 0.012) {
    const g = hueGap(hue(c.wall));
    if (g > 0) out.push({ id: 'wallWarm', p: Math.min(2, (g / 40) * Math.min(1, C(c.wall) / 0.03)), text: `a falszín ${hueWord(hue(c.wall))} árnyalatú – a meleg iránytól eltér (stílusajánlás)` });
  }
  // fa a fán: majdnem egyező faszín
  if (c.door && c.floor && woody(c.door) && woody(c.floor)) {
    const p = nearMiss(dE(c.door, c.floor));
    if (p) out.push({ id: 'woodDoorFloor', p, text: 'a faajtó és a fapadló színe majdnem egyezik – vagy egyezzen, vagy térjen el jobban' });
  }
  for (const w of c.woods ?? []) {
    if (c.floor && woody(c.floor)) {
      const p = nearMiss(dE(w, c.floor));
      if (p) out.push({ id: 'woodPanelFloor', p, text: 'a fa falpanel és a fapadló színe majdnem egyezik' });
    }
  }
  // a járólap és a padló „majdnem egyezése” szándékosan nincs: eltérő anyagnál a közeli tónus átmenet, nem hiba (a
  // 2026-12-21-i ellenőrzésben épp a meglévő járólapra és laminátra szólt volna); az alaptónus-ütközés marad
  // alaptónus
  if (c.wall && c.floor) {
    const p = undertone(c.wall, c.floor);
    if (p) out.push({ id: 'undertoneWallFloor', p, text: 'a fal és a padló alaptónusa ütközik (meleg és kékes-hideg)' });
  }
  if (c.hall && c.floor) {
    const p = undertone(c.hall, c.floor);
    if (p) out.push({ id: 'undertoneHallFloor', p, text: 'a járólap és a padló alaptónusa ütközik (meleg és kékes-hideg)' });
  }
  // erős színek: kiemelés, függöny, színes ajtó – egy-két hangsúly elég
  const strong = [(c.accents ?? []).some((a) => C(a) >= 0.06), !!c.curtain && C(c.curtain) >= 0.05, !!c.door && C(c.door) >= 0.07].filter(Boolean).length;
  if (strong >= 3) out.push({ id: 'strongCount', p: 1, text: 'három erős szín egyszerre (kiemelés, függöny, ajtó) – egy-két hangsúly elég' });
  return out;
}

function issues(c: Colors): Issue[] {
  const R = corpusRanges();
  const out: Issue[] = [];
  for (const r of RANGE_RULES) {
    const [lo, hi] = R.get(r.id)!;
    for (const x of r.get(c)) {
      const low = r.side !== 'high' ? Math.max(0, lo - x) : 0;
      const high = r.side !== 'low' ? Math.max(0, x - hi) : 0;
      if (low || high) out.push({ id: r.id, p: Math.max(low, high) / r.tol, text: low ? r.text[0] : r.text[1] });
      else out.push({ id: r.id, p: 0, text: '' });
    }
  }
  return [...out, ...principleIssues(c)];
}

/** Szabályonként átlag (a több előfordulás – pl. két kiemelt fal – nem adódik össze). */
function byRule(c: Colors): Map<string, { p: number; text: string }> {
  const m = new Map<string, { sum: number; n: number; max: number; text: string }>();
  for (const i of issues(c)) {
    const e = m.get(i.id) ?? { sum: 0, n: 0, max: -1, text: '' };
    e.sum += i.p;
    e.n++;
    if (i.p > e.max) Object.assign(e, { max: i.p, text: i.text });
    m.set(i.id, e);
  }
  return new Map([...m].map(([id, e]) => [id, { p: e.sum / e.n, text: e.text }]));
}

function penalty(c: Colors): number {
  let p = 0;
  for (const e of byRule(c).values()) p += e.p;
  return p;
}

/** Ennyi pont fölött a szabály figyelmeztetést ír. */
const WARN_AT = 0.3;
function warnings(c: Colors): string[] {
  return [...new Set([...byRule(c).values()].filter((e) => e.p >= WARN_AT && e.text).map((e) => e.text))];
}

/** Figyelmeztetések egy kész változatra (a beépített javaslatok átnézéséhez is). */
export function remixAudit(v: Variant): string[] {
  return warnings(colorsOf(v));
}

// ---------------------------------------------------------------------------
// Minta (beépített javaslat) választása

const GROUP_OF = new Map(VARIANT_GROUPS.flatMap((g) => g.ids.map((id) => [id, g.id] as const)));

const accentDist = (a: Variant, b: Variant) => {
  const x = Object.values(a.accents);
  const y = Object.values(b.accents);
  if (!x.length || !y.length) return x.length === y.length ? 0 : 0.08;
  return Math.min(...x.flatMap((p) => y.map((q) => dE(p, q))));
};

/** Elemenkénti távolság két változat között. */
function elemDist(k: RemixKey, a: Variant, b: Variant): number {
  switch (k) {
    case 'wall':
      return dE(a.wall, b.wall);
    case 'accents':
      return accentDist(a, b);
    case 'floor':
      return dE(a.floor.tone, b.floor.tone);
    case 'hall':
      return a.hallFloor && b.hallFloor ? dE(a.hallFloor.tone, b.hallFloor.tone) : a.hallFloor || b.hallFloor ? 0.05 : 0;
    case 'door':
      return dE(a.door, b.door) + ((a.doorStyle ?? 'flat') !== (b.doorStyle ?? 'flat') ? 0.03 : 0);
    case 'handle':
      return (a.handle ?? 'steel') === (b.handle ?? 'steel') ? 0 : 0.08;
    case 'skirting':
      return a.skirting.mode === b.skirting.mode ? 0 : 0.03;
    case 'curtain':
      return a.curtain.on && b.curtain.on ? dE(a.curtain.color, b.curtain.color) : 0;
    case 'light':
      return 0;
  }
}

const COLOR_KEYS: RemixKey[] = ['wall', 'accents', 'floor', 'hall', 'door', 'handle', 'skirting', 'curtain'];

/** Súlyozott véletlen a legjobb `top` közül (kisebb pontszám a jobb). */
function pickWeighted<T>(items: { x: T; s: number }[], top: number, rand: () => number, temp = 0.05): T {
  const best = [...items].sort((p, q) => p.s - q.s).slice(0, top);
  const w = best.map((x) => Math.exp(-(x.s - best[0].s) / temp));
  let r = rand() * w.reduce((s, x) => s + x, 0);
  let i = 0;
  while (i < best.length - 1 && (r -= w[i]) > 0) i++;
  return best[i].x;
}

function pickDonors(src: Variant, pins: Set<RemixKey>, level: RemixLevel, n: number, rand: () => number, favs: Set<string>, extra: Variant[]): Variant[] {
  // a beépített javaslatok mellett a saját és a kedvenc változatok is minták lehetnek (2026-12-21, user)
  const pool = [...DEFAULT_VARIANTS, ...extra.filter((x) => !BUILTIN.has(x.id))];
  const scored = pool.filter((d) => level === 'small' || d.id !== src.id).map((d) => {
    const fit = [...pins].reduce((s, k) => s + elemDist(k, d, src), 0);
    const diff = COLOR_KEYS.filter((k) => !pins.has(k)).reduce((s, k) => s + elemDist(k, d, src), 0);
    const s = level === 'small' ? fit + 0.6 * diff : level === 'medium' ? fit : fit - 0.2 * diff;
    return { d, s: s - (favs.has(d.id) ? 0.03 : 0) };
  });
  const out: Variant[] = [];
  const groups = new Map<string, number>();
  while (out.length < n && scored.length) {
    // a már választott stílusvonal kis levonást kap (változatosság), majd súlyozott véletlen a legjobbak közül
    const adj = scored.map((x) => ({ x: x.d, s: x.s + (level === 'small' ? 0 : 0.15 * (groups.get(GROUP_OF.get(x.d.id) ?? '') ?? 0)) }));
    const pick = pickWeighted(adj, level === 'small' ? 3 : 6, rand);
    out.push(pick);
    const g = GROUP_OF.get(pick.id) ?? '';
    groups.set(g, (groups.get(g) ?? 0) + 1);
    // kis eltérésnél ugyanaz a minta többször is jöhet (a termékek úgyis mások); egyébként mindegyik egyszer
    if (level !== 'small') scored.splice(scored.findIndex((x) => x.d.id === pick.id), 1);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Wada-paletták

export interface WadaColor {
  name: string;
  hex: string;
}
/** A 348 kombináció (2–4 szín), a könyv sorszámával. */
export const WADA_PALETTES: { id: number; colors: WadaColor[] }[] = (() => {
  const m = new Map<number, WadaColor[]>();
  for (const c of wadaData.colors) for (const k of c.combinations) m.set(k, [...(m.get(k) ?? []), { name: c.name, hex: c.hex }]);
  return [...m].sort((a, b) => a[0] - b[0]).map(([id, colors]) => ({ id, colors }));
})();
export const WADA_SOURCE = wadaData.meta;

/** Egy paletta felületekre tompított célszínei. */
interface WadaPick {
  id: number;
  colors: WadaColor[];
  wall: string;
  accents: string[];
  curtain: string;
  textile: string;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);
/** A színt a felület tartományába hozza: világosság és króma korlátozva, az árnyalat marad. */
const tame = (hex: string, Lr: [number, number], Cmax: number) => {
  const c = toLch(hex);
  return oklchHex(clamp(c.L, Lr[0], Lr[1]), Math.min(c.C, Cmax), c.h);
};

/**
 * Szerepek: a legvilágosabb szín adja a falat (nagyon világosra és tompára hozva); a többiből a legkevésbé telített a
 * kiemelés (nagy felület), a következő a függöny, a legtelítettebb a textil – kis felületre a könyv színe közel marad.
 */
function wadaRoles(p: { id: number; colors: WadaColor[] }): WadaPick {
  const byL = [...p.colors].sort((a, b) => L(b.hex) - L(a.hex));
  const base = byL[0];
  const rest = (p.colors.length > 2 ? byL.slice(1) : byL).sort((a, b) => C(a.hex) - C(b.hex));
  // a fal a meleg irányban marad: nem meleg árnyalatnál szinte semleges (a színt a kiemelés hordozza)
  const wallC = Math.min(C(base.hex) * 0.35, hueGap(hue(base.hex)) > 0 ? 0.01 : 0.03);
  return {
    id: p.id,
    colors: p.colors,
    wall: oklchHex(clamp(L(base.hex), 0.9, 0.95), wallC, hue(base.hex)),
    accents: [tame(rest[0].hex, [0.45, 0.85], 0.085), tame((rest[1] ?? rest[0]).hex, [0.6, 0.88], 0.07)],
    curtain: tame((rest[1] ?? rest[0]).hex, [0.58, 0.85], 0.065),
    textile: tame(rest[rest.length - 1].hex, [0.35, 0.85], 0.12),
  };
}

/** Paletták a megtartott elemekhez: a bepipált színes elem közelében lévő színt tartalmazók előnyben. */
function pickPalettes(src: Variant, pins: Set<RemixKey>, level: RemixLevel, n: number, rand: () => number): WadaPick[] {
  const anchors: string[] = [];
  if (pins.has('accents')) anchors.push(...(colorsOf(src).accents ?? []));
  if (pins.has('curtain') && src.curtain.on) anchors.push(src.curtain.color);
  if (pins.has('door') && C(src.door) >= 0.03) anchors.push(src.door);
  // a megtartott fapadlóhoz a hozzá közeli (barnás) színt tartalmazó paletta kis előnyt kap
  const floorAnchor = pins.has('floor') ? src.floor.tone : undefined;
  const current = [...(colorsOf(src).accents ?? []), ...(src.curtain.on ? [src.curtain.color] : [])];
  const scored = WADA_PALETTES.map((p) => {
    const r = wadaRoles(p);
    const targets = [...r.accents, r.curtain, r.textile];
    const near = (x: string) => Math.min(...targets.map((t) => dE(t, x)));
    const fit = anchors.length ? anchors.reduce((s, a) => s + near(a), 0) / anchors.length : 0;
    const sim = current.length ? current.reduce((s, a) => s + near(a), 0) / current.length : 0;
    // a túl harsány paletta (sok tompítás kell) kis levonást kap
    const loud = p.colors.reduce((s, c) => s + Math.max(0, C(c.hex) - 0.12), 0) / p.colors.length;
    const floorFit = floorAnchor ? 0.5 * Math.min(...p.colors.map((x) => dE(x.hex, floorAnchor))) : 0;
    const s = fit + floorFit + loud + (level === 'small' ? 1.2 * sim : level === 'large' ? -0.2 * sim : 0);
    return { x: r, s };
  });
  const out: WadaPick[] = [];
  while (out.length < n && scored.length) {
    // széles merítés: horgony nélkül a pontszámok közel vannak, így változatos marad
    const pick = pickWeighted(scored, anchors.length ? 12 : 30, rand, 0.05);
    out.push(pick);
    scored.splice(scored.findIndex((x) => x.x === pick), 1);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Termékválasztás

/** Ennyivel kell legalább eltérnie a szabad elemnek a kiinduló változatétól (OKLab ΔE), elemszorzóval. */
const MIN_CHANGE: Record<RemixLevel, number> = { small: 0.018, medium: 0.04, large: 0.075 };
// a fal, az ajtó és a fátyol háttérelem: elég, ha más termék; az új színirányt főleg a kiemelés, a függöny és a padló hozza
const CHANGE_FACTOR: Record<string, number> = { wall: 0.3, door: 0.3, sheer: 0.3, floor: 0.7, hall: 0.6, curtain: 0.8 };
const JITTER: Record<RemixLevel, number> = { small: 0.012, medium: 0.025, large: 0.04 };
const SOURCE_PENALTY: Partial<Record<ColorSource, number>> = { 'color-name': 0.02, 'site-photo': 0.01 };
/** Az arányszabályok súlya a célszíntől való távolsághoz képest (1 pont ≈ 0,05 ΔE). */
const RULE_WEIGHT = 0.05;

interface Ctx {
  level: RemixLevel;
  rand: () => number;
  /** A korábbi jelöltekben már szereplő termékek (elemenként) – változatosság. */
  used: Map<string, Set<string>>;
}

function choose<T extends { id: string; hex: string; hexSource: ColorSource }>(
  ctx: Ctx,
  elem: string,
  pool: T[],
  target: string,
  current: string | undefined,
  colorsWith: (hex: string) => Colors,
  extra: (p: T) => number = () => 0,
): T {
  const minChange = MIN_CHANGE[ctx.level] * (CHANGE_FACTOR[elem] ?? 1);
  const used = ctx.used.get(elem) ?? new Set<string>();
  // előszűrés a célszín közelére (a szabályok kiértékelése drágább)
  const near = pool
    .map((p) => ({ p, d: dE(p.hex, target) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 120);
  let best: T = near[0].p;
  let bestS = Infinity;
  for (const { p, d } of near) {
    let s = d + RULE_WEIGHT * penalty(colorsWith(p.hex)) + extra(p) + (SOURCE_PENALTY[p.hexSource] ?? 0);
    if (current && dE(p.hex, current) < minChange) s += 0.5;
    if (used.has(p.id)) s += 0.06;
    s += ctx.rand() * JITTER[ctx.level];
    if (s < bestS) {
      bestS = s;
      best = p;
    }
  }
  used.add(best.id);
  ctx.used.set(elem, used);
  return best;
}

// a kiválasztható termékkörök (egyszer számolva)
let pools: { wall: PaintProduct[]; accent: PaintProduct[]; floor: FloorProduct[]; hall: FloorProduct[]; curtain: CurtainProduct[]; sheer: CurtainProduct[] } | null = null;
function getPools() {
  if (pools) return pools;
  const paints = PAINT_PRODUCTS.filter((p) => p.family !== 'vivid');
  const wallL = corpusRanges().get('wallL')!;
  pools = {
    // falnak csak a javaslatok falszíneihez hasonlóan világos festék (a sötétebbek kiemelésnek valók)
    wall: paints.filter((p) => L(p.hex) >= wallL[0] - 0.04),
    accent: paints,
    floor: FLOOR_PRODUCTS.filter((p) => p.pattern !== 'tile'),
    hall: FLOOR_PRODUCTS.filter((p) => p.pattern === 'tile'),
    curtain: CURTAIN_PRODUCTS.filter((p) => p.type !== 'sheer'),
    sheer: CURTAIN_PRODUCTS.filter((p) => p.type === 'sheer'),
  };
  return pools;
}

// ---------------------------------------------------------------------------
// Jelöltek

export interface RemixCandidate {
  /** A kész változat (az azonosítót és a nevet a hívó adja véglegesen). */
  variant: Variant;
  donor: Variant;
  /** A Wada-paletta, ha az adta a színirányt. */
  wada?: { id: number; colors: WadaColor[] };
  /** A választott termékek elemenként: [címke, termék rövid neve, szín, megtartott-e]. */
  parts: { label: string; name: string; hex: string; kept: boolean }[];
  warnings: string[];
}

const HANDLE_TEXT: Record<HandleFinish, string> = { steel: 'inox', black: 'fekete', brass: 'sárgaréz' };
const SKIRT_TEXT = { wall: 'falszínű', door: 'ajtószínű', white: 'fehér' } as const;
/** Rövid név: a beépített javaslatnál a szám (pl. „J5”), a saját változatnál a teljes név idézőjelben. */
const short = (v: Variant) => (BUILTIN.has(v.id) ? v.name.split(' – ')[0] : `„${v.name}”`);
const BUILTIN = new Set(DEFAULT_VARIANTS.map((v) => v.id));
/** Festéknév; a névtelen Dulux kevert színeknél a kód. */
const paintTitle = (p: PaintProduct) => (p.name === 'kevert szín' ? `${p.code} (kevert)` : p.name);
const paintName = (p?: PaintProduct) => (p ? `${p.brand} ${paintTitle(p)}` : '');
const roomLabel: Record<string, string> = { nappali: 'nappali', halo: 'háló', dolgozo: 'dolgozó', eloszoba: 'előszoba', kozlekedo: 'közlekedő' };

/** Elemcímkék a választóhoz és a jelöltlistához. */
export const REMIX_LABEL: Record<RemixKey, string> = {
  wall: 'Falszín',
  accents: 'Kiemelt falak',
  floor: 'Padló',
  hall: 'Járólapos zóna',
  door: 'Ajtók',
  handle: 'Kilincs',
  skirting: 'Szegélyléc',
  curtain: 'Függöny',
  light: 'Világítási terv',
};

/** A változatban jelen lévő, megtartható elemek. */
export function remixKeys(v: Variant): RemixKey[] {
  return (['wall', 'accents', 'floor', 'hall', 'door', 'handle', 'skirting', 'curtain', 'light'] as RemixKey[]).filter(
    (k) => (k !== 'accents' || Object.keys(v.accents).length > 0) && (k !== 'hall' || !!v.hallFloor) && (k !== 'curtain' || v.curtain.on),
  );
}

function generate(src: Variant, donor: Variant, pins: Set<RemixKey>, ctx: Ctx, wada?: WadaPick): RemixCandidate {
  const P = getPools();
  const v: Variant = structuredClone(src);
  delete v.feedback;
  delete v.wada;
  if (wada) v.wada = { id: wada.id, colors: wada.colors.map((x) => ({ name: x.name, hex: x.hex })) };
  v.products = { ...(src.products ?? {}) };
  const c: Colors = {};
  const kept = (k: RemixKey) => pins.has(k);
  const big = ctx.level === 'large';
  const srcColors = colorsOf(src);
  // a megtartott elemek színe ismert, a többi sorban kerül be: padló → fal → ajtó → kiemelés → járólap → függöny
  if (kept('wall')) c.wall = src.wall;
  if (kept('floor')) c.floor = src.floor.tone;
  if (kept('door')) c.door = src.door;
  if (kept('accents')) Object.assign(c, { accents: srcColors.accents, woods: srcColors.woods });
  if (kept('hall')) c.hall = srcColors.hall;
  if (kept('curtain')) Object.assign(c, { curtain: srcColors.curtain, sheer: srcColors.sheer });

  if (!kept('floor')) {
    // a lerakási minta (hajópadló / halszálka) kis és közepes eltérésnél marad, nagynál a mintáé
    const pattern = big ? donor.floor.pattern : src.floor.pattern;
    const pool = P.floor.filter((p) => p.pattern === (pattern === 'tile' ? 'plank' : pattern));
    const p = choose(ctx, 'floor', pool, donor.floor.tone, src.floor.tone, (h) => ({ ...c, floor: h }));
    v.floor = { pattern: p.pattern, tone: p.hex, dir: src.floor.dir, ...(p.size ? { plank: { l: p.size.l, w: p.size.w } } : {}) };
    v.products.floor = p.id;
    c.floor = p.hex;
  }
  if (!kept('wall')) {
    const p = choose(ctx, 'wall', P.wall, wada?.wall ?? donor.wall, src.wall, (h) => ({ ...c, wall: h }));
    v.wall = p.hex;
    v.products.wall = p.id;
    c.wall = p.hex;
  }
  if (!kept('door')) {
    const style = big ? (donor.doorStyle ?? 'flat') : (src.doorStyle ?? 'flat');
    const p = choose<DoorProduct>(ctx, 'door', DOOR_PRODUCTS, donor.door, src.door, (h) => ({ ...c, door: h }), (d) => (d.style === style ? 0 : 0.05));
    v.door = p.hex;
    v.doorStyle = p.style;
    v.products.door = p.id;
    c.door = p.hex;
  }
  if (!kept('handle')) v.handle = donor.handle ?? 'steel';
  if (!kept('skirting')) v.skirting = { h: src.skirting.h, mode: donor.skirting.mode };

  if (!kept('accents')) {
    // a kiemelt falak helye a kiinduló változaté (ha nincs, a mintáé); fa falpanel: kis/közepes eltérésnél ahol eddig, nagynál ahol a mintában
    const keys = Object.keys(src.accents).length ? Object.keys(src.accents) : Object.keys(donor.accents);
    const donorAcc = Object.entries(donor.accents);
    v.accents = {};
    v.accentWood = [];
    for (const k of Object.keys(src.accents)) delete v.products[`accent:${k}`];
    c.accents = [];
    c.woods = [];
    let painted = 0;
    for (const k of keys) {
      const wood = big ? !!donor.accentWood?.includes(k) : !!src.accentWood?.includes(k);
      // fa falpanelhez a minta fatónusa kell (a Wada-színek festékre valók)
      const fromDonor = donor.accents[k] ?? donorAcc[0]?.[1] ?? src.accents[k];
      const target = !wood && wada ? wada.accents[Math.min(painted, wada.accents.length - 1)] : fromDonor;
      if (!target) continue;
      const pool = wood ? WALL_PANELS : P.accent;
      const p = choose(ctx, wood ? 'panel' : 'accent', pool, target, src.accents[k], (h) =>
        wood ? { ...c, woods: [...(c.woods ?? []), h] } : { ...c, accents: [...(c.accents ?? []), h] },
      );
      v.accents[k] = p.hex;
      v.products[`accent:${k}`] = p.id;
      if (wood) {
        v.accentWood.push(k);
        c.woods.push(p.hex);
      } else {
        c.accents.push(p.hex);
        painted++;
      }
    }
    if (!v.accentWood.length) delete v.accentWood;
  }
  if (!kept('hall') && src.hallFloor) {
    const p = choose(ctx, 'hall', P.hall, donor.hallFloor?.tone ?? src.hallFloor.tone, src.hallFloor.tone, (h) => ({ ...c, hall: h }));
    v.hallFloor = { pattern: 'tile', tone: p.hex, ...(p.size ? { plank: { l: p.size.l, w: p.size.w } } : {}) };
    v.products.hallFloor = p.id;
    c.hall = p.hex;
  }
  if (!kept('curtain') && src.curtain.on) {
    const target = wada?.curtain ?? (donor.curtain.on ? donor.curtain.color : src.curtain.color);
    const p = choose(ctx, 'curtain', P.curtain, target, src.curtain.color, (h) => ({ ...c, curtain: h }));
    v.curtain = { ...src.curtain, color: p.hex };
    v.products.curtain = p.id;
    c.curtain = p.hex;
    if (src.curtain.sheerLayer) {
      const s = choose(ctx, 'sheer', P.sheer, donor.curtain.sheerLayer ?? src.curtain.sheerLayer, src.curtain.sheerLayer, (h) => ({ ...c, sheer: h }));
      v.curtain.sheerLayer = s.hex;
      v.products.sheer = s.id;
      c.sheer = s.hex;
    }
  }
  if (!kept('light')) v.lightPlanId = donor.lightPlanId;
  v.textile = wada?.textile ?? donor.textile;

  // leírás és összegzés
  const accName = (k: string) => {
    const [room] = k.split('.');
    const p = findPaint(v.products?.[`accent:${k}`]);
    return `${roomLabel[room] ?? room}: ${p ? paintName(p) : v.accents[k]}`;
  };
  const floor = findFloor(v.products.floor);
  const door = findDoor(v.products.door);
  const curtain = findCurtain(v.products.curtain);
  const parts: RemixCandidate['parts'] = [
    { label: 'Fal', name: paintName(findPaint(v.products.wall)) || v.wall, hex: v.wall, kept: kept('wall') },
    ...Object.keys(v.accents).map((k) => ({ label: 'Kiemelés', name: accName(k), hex: v.accents[k], kept: kept('accents') })),
    { label: 'Padló', name: floor ? (floor.existing ? `meglévő ${floor.name.toLowerCase()}` : `${floor.store}: ${floor.name}`) : v.floor.tone, hex: v.floor.tone, kept: kept('floor') },
    ...(v.hallFloor ? [{ label: 'Járólap', name: findFloor(v.products.hallFloor)?.name ?? v.hallFloor.tone, hex: v.hallFloor.tone, kept: kept('hall') }] : []),
    { label: 'Ajtó', name: `${door ? `${door.store}: ${door.name}` : v.door}, ${HANDLE_TEXT[v.handle ?? 'steel']} kilincs`, hex: v.door, kept: kept('door') },
    ...(v.curtain.on ? [{ label: 'Függöny', name: curtain ? `${curtain.store}: ${curtain.name}` : v.curtain.color, hex: v.curtain.color, kept: kept('curtain') }] : []),
  ];
  const keptText = [...pins].map((k) => REMIX_LABEL[k].toLowerCase()).join(', ');
  const day = new Date().toISOString().slice(0, 10);
  const head = DEFAULT_VARIANTS.find((x) => x.id === src.id) ? short(src) : `„${src.name}”`;
  const wadaText = wada
    ? `A fal, a kiemelés, a függöny és az ágytextil színiránya Sanzo Wada „A Dictionary of Color Combinations” ${wada.id}. kombinációjából (${wada.colors.map((x) => x.name).join(', ')}), felületenként tompítva; a padló, az ajtó és a világítás a(z) ${short(donor)} alapján. `
    : `A többi elem a(z) ${short(donor)} párosításai alapján. `;
  v.note =
    `Gépi összeállítás (${day}) – nem lakberendezői javaslat, a színeket mintán kell ellenőrizni. ` +
    (keptText ? `A(z) ${head} változatból megtartva: ${keptText}. ` : `Kiindulás: ${head}. `) +
    wadaText +
    'Valós katalógustermékek: ' +
    parts
      .filter((p) => !p.kept)
      .map((p) => `${p.label.toLowerCase()} – ${p.name}`)
      .join('; ') +
    `. Szegélyléc: ${SKIRT_TEXT[v.skirting.mode]}.` +
    (wada ? ` Kis felületre (párna, pléd, váza, kép) a kombináció eredeti színei: ${wada.colors.map((x) => `${x.name} ${x.hex}`).join(', ')}.` : '');
  const main = Object.keys(v.accents)[0];
  const accP = main ? findPaint(v.products[`accent:${main}`]) : undefined;
  const wallP = findPaint(v.products.wall);
  v.name = `Hozzáillő – ${wada ? `Wada ${wada.id}: ` : ''}${accP ? paintTitle(accP) : wallP ? paintTitle(wallP) : 'új színek'}, ${floor ? (floor.existing ? 'meglévő padló' : floor.name.split(/ [-–] /)[0].slice(0, 32)) : 'padló'}`;
  return { variant: v, donor, wada: wada && { id: wada.id, colors: wada.colors }, parts, warnings: warnings(c) };
}

/**
 * `n` jelölt a kiinduló változatból: a `pins` elemek megmaradnak, a többi a mintákból és az arányokból.
 * `favs`: a kedvencnek jelölt beépített javaslatok (mintaként kis előnyt kapnak). `source`: 'wada' esetén a fal, a
 * kiemelés, a függöny és a textil színirányát egy Wada-kombináció adja.
 */
export function remixCandidates(
  src: Variant,
  pins: Set<RemixKey>,
  level: RemixLevel,
  seed: number,
  n = 4,
  favs = new Set<string>(),
  source: RemixSource = 'variants',
  /** További minták: a saját (nem beépített) változatok, pl. a kedvencek és a mentett Hozzáillő változatok. */
  extraDonors: Variant[] = [],
): RemixCandidate[] {
  const rand = rng(seed * 7919 + (level === 'small' ? 1 : level === 'medium' ? 2 : 3) + (source === 'wada' ? 101 : 0));
  const donors = pickDonors(src, pins, level, n, rand, favs, extraDonors);
  const palettes = source === 'wada' ? pickPalettes(src, pins, level, n, rand) : [];
  const ctx: Ctx = { level, rand, used: new Map() };
  return donors.map((d, i) => generate(src, d, pins, ctx, palettes[i]));
}
