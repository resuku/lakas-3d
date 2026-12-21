import { CHOICE_GROUPS } from '../data/choices';
import { findCurtain, findDoor, findFloor, findPaint, WALL_PANELS } from '../data/products';
import { ROOMS } from '../data/rooms';
import type { LightPlan, Opening, Room, Variant, WallId } from '../model/types';
import { suggestFurniture } from './furnitureSets';
import { roomFloor } from './floors';
import { WALL_IDS } from './geom';
import { ASSUME, shoppingList, shoppingTotal, wallAreas, type ShoppingRow } from './shopping';

// Kimutatások (2026-12-21, user): anyagkiírás szakmánként, ajtók nyílásonként, költségkeret, mintalista. Mind a modell
// méreteiből és a változat termékeiből számol; tervezési becslés – ajánlatkérés és rendelés előtt helyszíni felmérés kell.

/** Egy táblázat a kimutatásban (képernyőn, nyomtatásban és CSV-ben ugyanaz). */
export interface Sheet {
  title: string;
  cols: string[];
  rows: (string | number)[][];
  /** Számoszlopok indexe (jobbra igazítva). */
  num?: number[];
  notes?: string[];
}

/** Ajtó neve: gyártó, termékcsalád (ha a gyártót nem ismétli), szín. */
const doorName = (d: { manufacturer: string; line: string; name: string }) =>
  [d.line.startsWith(d.manufacturer) ? d.line : `${d.manufacturer} ${d.line}`, d.name.startsWith(d.line) ? d.name.slice(d.line.length).replace(/^ – /, '') : d.name].filter(Boolean).join(' – ');
const dec = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
const m = (mmv: number) => mmv / 1000;
const ft = (n: number) => `${Math.round(n).toLocaleString('hu-HU')} Ft`;

/** CSV Excelhez: pontosvessző, UTF-8 BOM; a táblák egymás alatt, címmel. */
export function sheetsCsv(title: string, sheets: Sheet[]) {
  const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [q(title)];
  for (const s of sheets) lines.push('', q(s.title), s.cols.map(q).join(';'), ...s.rows.map((r) => r.map(q).join(';')), ...(s.notes ?? []).map((n) => q(n)));
  return '\uFEFF' + lines.join('\r\n');
}

// ---------------------------------------------------------------------------
// Falszakaszok a padló mentén: járólapos / fő burkolat, nyílások és gardrób nélkül (szegély, lábazat)

interface Span {
  wall: WallId;
  a: number;
  b: number;
}

/** Padlószintű nyílás (ajtó, átjáró) szakasza a falon (mm). */
const floorOpenings = (r: Room) => r.openings.filter((o) => o.kind !== 'window' && o.bottom.v < 50);

function subtract(spans: Span[], cut: Span[]): Span[] {
  let out = spans;
  for (const c of cut)
    out = out.flatMap((s) => {
      if (s.wall !== c.wall || c.b <= s.a || c.a >= s.b) return [s];
      return [
        ...(c.a > s.a ? [{ ...s, b: c.a }] : []),
        ...(c.b < s.b ? [{ ...s, a: c.b }] : []),
      ];
    });
  return out;
}

const len = (spans: Span[]) => spans.reduce((a, s) => a + (s.b - s.a), 0);

/** A falak teljes hossza (mm) a helyiség rendszerében. */
function wallLen(r: Room, w: WallId) {
  return w === 'z0' || w === 'z1' ? r.size.x.v : r.size.z.v;
}

/** A járólapos zóna falmenti szakaszai (mm); a teljes helyiség, ha az egész járólapos. */
function hallSpans(r: Room, v: Variant): Span[] {
  if (roomFloor(r, v).kind === 'hall') return WALL_IDS.map((w) => ({ wall: w, a: 0, b: wallLen(r, w) }));
  const z = r.floorZone;
  if (!z || !v.hallFloor) return [];
  const X = r.size.x.v;
  const Z = r.size.z.v;
  const out: Span[] = [];
  if (z.x0.v <= 10) out.push({ wall: 'x0', a: z.z0.v, b: z.z1.v });
  if (X - z.x1.v <= 10) out.push({ wall: 'x1', a: z.z0.v, b: z.z1.v });
  if (z.z0.v <= 10) out.push({ wall: 'z0', a: z.x0.v, b: z.x1.v });
  if (Z - z.z1.v <= 10) out.push({ wall: 'z1', a: z.x0.v, b: z.x1.v });
  return out;
}

/** A nappali járólapos zónájának belső határa (mm): ahol a zóna széle nem falon fut – burkolatváltó profil. */
function zoneInnerEdge(r: Room, v: Variant) {
  const z = r.floorZone;
  if (!z || !v.hallFloor || roomFloor(r, v).kind === 'hall') return 0;
  const X = r.size.x.v;
  const Z = r.size.z.v;
  const w = z.x1.v - z.x0.v;
  const d = z.z1.v - z.z0.v;
  return (z.x0.v > 10 ? d : 0) + (X - z.x1.v > 10 ? d : 0) + (z.z0.v > 10 ? w : 0) + (Z - z.z1.v > 10 ? w : 0);
}

/** Gardrób (megmaradó) által takart falmenti szakaszok: itt nincs szegély. */
function wardrobeSpans(r: Room): Span[] {
  const w = r.wardrobe;
  if (!w || !w.keep) return [];
  const out: Span[] = [{ wall: w.wall, a: w.from.v, b: w.to.v }];
  const d = w.depth.v;
  const along = w.wall === 'x0' || w.wall === 'x1' ? (['z0', 'z1'] as WallId[]) : (['x0', 'x1'] as WallId[]);
  for (const adj of along) {
    // a gardrób a szomszédos fal elején vagy végén áll (a mélységével)
    const atStart = w.wall === 'x0' || w.wall === 'z0';
    const L = wallLen(r, adj);
    const touches = adj === along[0] ? w.from.v <= 10 : wallLen(r, w.wall) - w.to.v <= 10;
    if (touches) out.push({ wall: adj, a: atStart ? 0 : L - d, b: atStart ? d : L });
  }
  return out;
}

/** Padló melletti falszakaszok burkolat szerint (mm), nyílások és gardrób nélkül. */
function skirtingSpans(r: Room, v: Variant) {
  const all: Span[] = WALL_IDS.map((w) => ({ wall: w, a: 0, b: wallLen(r, w) }));
  const holes = [...floorOpenings(r).map((o) => ({ wall: o.wall, a: o.offset.v, b: o.offset.v + o.width.v })), ...wardrobeSpans(r)];
  const hall = hallSpans(r, v);
  return { hall: subtract(hall, holes), main: subtract(subtract(all, hall), holes) };
}

/** Melyik helyiségekben szerepel ugyanaz a nyílás (azonosító szerint). */
function openingRooms() {
  const map = new Map<string, { room: Room; o: Opening }[]>();
  for (const r of ROOMS) for (const o of r.openings) if (o.kind !== 'window') map.set(o.id, [...(map.get(o.id) ?? []), { room: r, o }]);
  return map;
}

/** A nyílás burkolata az adott helyiség felől: járólapos vagy fő (a nyílás közepe a járólapos szakaszon van-e). */
function openingSide(r: Room, o: Opening, v: Variant): 'hall' | 'main' {
  const mid = o.offset.v + o.width.v / 2;
  return hallSpans(r, v).some((s) => s.wall === o.wall && mid >= s.a && mid <= s.b) ? 'hall' : 'main';
}

const UNMODELLED: Record<string, string> = { 'BE-01': 'bejárat', 'AJ-03': 'konyha', 'AJ-04': 'fürdő', 'AJ-05': 'WC', 'AJ-06': 'tároló' };

// ---------------------------------------------------------------------------
// Anyagkiírás szakmánként

export function takeoff(v: Variant): Sheet[] {
  const sheets: Sheet[] = [];
  const area = (r: Room) => m(r.size.x.v) * m(r.size.z.v);
  const paintName = (pid: string | undefined, hex: string) => {
    const p = findPaint(pid);
    return p ? `${p.brand} ${p.name}${p.code && p.code !== p.name ? ` (${p.code})` : ''}` : `kézi szín ${hex} (nincs termék)`;
  };

  // Festő: helyiségenként és színenként
  const paintRows: (string | number)[][] = [];
  const perPaint = new Map<string, { name: string; a: number }>();
  const addPaint = (key: string, name: string, a: number) => {
    const cur = perPaint.get(key) ?? { name, a: 0 };
    cur.a += a;
    perPaint.set(key, cur);
  };
  const panelRows: (string | number)[][] = [];
  for (const r of ROOMS) {
    const walls = wallAreas(r);
    let base = 0;
    for (const [w, a] of Object.entries(walls)) {
      const k = `${r.id}.${w}`;
      if (!v.accents[k]) {
        base += a;
        continue;
      }
      const pid = v.products?.[`accent:${k}`];
      const wallName = r.walls[w as WallId].name;
      if (v.accentWood?.includes(k) || pid?.startsWith('panel-')) {
        const p = findPaint(pid) ?? WALL_PANELS.find((x) => x.id === pid);
        panelRows.push([r.name, wallName, p ? `${p.brand} – ${p.name}` : 'fa falpanel (nincs termék)', dec(a)]);
        continue;
      }
      paintRows.push([r.name, `Kiemelt fal – ${wallName}`, paintName(pid, v.accents[k]), dec(a), dec((a * ASSUME.coats) / ASSUME.m2PerLitre)]);
      addPaint(pid ?? v.accents[k], paintName(pid, v.accents[k]), a);
    }
    paintRows.push([r.name, 'Falak (alapszín)', paintName(v.products?.wall, v.wall), dec(base), dec((base * ASSUME.coats) / ASSUME.m2PerLitre)]);
    addPaint(v.products?.wall ?? v.wall, paintName(v.products?.wall, v.wall), base);
    paintRows.push([r.name, 'Mennyezet', paintName(v.products?.ceiling, v.ceiling), dec(area(r)), dec((area(r) * ASSUME.coats) / ASSUME.m2PerLitre)]);
    addPaint(v.products?.ceiling ?? `c:${v.ceiling}`, paintName(v.products?.ceiling, v.ceiling), area(r));
  }
  for (const { name, a } of perPaint.values()) paintRows.push(['Összesen', 'színenként', name, dec(a), dec((a * ASSUME.coats) / ASSUME.m2PerLitre)]);
  sheets.push({
    title: 'Festő – falak és mennyezet',
    cols: ['Helyiség', 'Felület', 'Szín / termék', 'Felület (m²)', `Festék (l, ${ASSUME.coats} réteg)`],
    rows: paintRows,
    num: [3, 4],
    notes: [
      `Falfelület a nyílások nélkül, a modell méreteiből; a teljes falat takaró gardrób mögött nincs festés. Festék: ${ASSUME.coats} réteg, ${ASSUME.m2PerLitre} m²/l (óvatos kiadósság) – a gyártói adat a mérvadó.`,
      'Nincs benne: alapozó, glettelés, javítás (a falak állapota helyszíni felmérés), a koszorú bontása utáni mennyezet-helyreállítás, ajtótokok és radiátorok festése.',
    ],
  });
  if (panelRows.length)
    sheets.push({
      title: 'Fa falpanel (szerelő / asztalos)',
      cols: ['Helyiség', 'Fal', 'Termék', 'Felület (m²)'],
      rows: panelRows,
      num: [3],
      notes: ['A teljes falszakasz felülete a nyílások nélkül; a táblaszám a Termékek lapon (bevásárlólista).'],
    });

  // Burkolatok: járólap és fő padló, szegély / lábazat, profilok
  const ops = openingRooms();
  const hallP = findFloor(v.products?.hallFloor);
  const mainP = findFloor(v.products?.floor);
  const tileRows: (string | number)[][] = [];
  const floorRows: (string | number)[][] = [];
  let tileArea = 0;
  let tileSkirt = 0;
  let floorArea = 0;
  let floorSkirt = 0;
  for (const r of ROOMS) {
    const f = roomFloor(r, v);
    const { hall, main } = skirtingSpans(r, v);
    const zoneA = f.kind === 'hall' ? area(r) : r.floorZone && v.hallFloor ? m(r.floorZone.x1.v - r.floorZone.x0.v) * m(r.floorZone.z1.v - r.floorZone.z0.v) : 0;
    if (zoneA > 0) {
      tileArea += zoneA;
      tileSkirt += len(hall);
      tileRows.push([f.kind === 'hall' ? r.name : `${r.name} (dolgozó felőli sáv)`, dec(zoneA), dec(zoneA * ASSUME.floorWaste), dec(m(len(hall)))]);
    }
    if (f.kind === 'alt') {
      tileRows.push([r.name, '–', '–', '–', 'a meglévő járólap marad (ebben a változatban nincs új burkolat)']);
      continue;
    }
    const mainA = f.kind === 'hall' ? 0 : area(r) - zoneA;
    if (mainA > 0) {
      floorArea += mainA;
      floorSkirt += len(main);
      floorRows.push([r.name, dec(mainA), mainP?.existing ? '–' : dec(mainA * ASSUME.floorWaste), dec(m(len(main)))]);
    }
  }
  // profilok: burkolatváltás a nyílásokban és a nappali sáv belső határán; csatlakozás a nem tervezett helyiségekhez
  const profRows: (string | number)[][] = [];
  for (const [id, list] of ops) {
    const sides = list.map(({ room, o }) => openingSide(room, o, v));
    const w = list[0].o.width.v;
    const names = list.map((x) => x.room.name).join(' – ');
    if (UNMODELLED[id])
      profRows.push([id, `${names} – ${UNMODELLED[id]}`, dec(m(w), 2), sides[0] === 'hall' ? 'járólap → meglévő burkolat' : 'padló → meglévő burkolat', 'csatlakozó / küszöbprofil (a szomszéd burkolata nem része a tervnek)']);
    else if (list.length === 2 && sides[0] !== sides[1]) profRows.push([id, names, dec(m(w), 2), 'járólap ↔ padló', 'burkolatváltó profil']);
    else if (list.length === 2 && sides[0] === 'main' && sides[1] === 'main' && !mainP?.existing) profRows.push([id, names, dec(m(w), 2), 'padló ↔ padló', 'dilatációs profil, ha a gyártó előírja']);
  }
  for (const r of ROOMS) {
    const e = zoneInnerEdge(r, v);
    if (e > 0) profRows.push(['–', `${r.name} – a járólapos sáv belső határa`, dec(m(e), 2), 'járólap ↔ padló', 'burkolatváltó profil']);
  }
  if (v.hallFloor && !hallP?.existing)
    sheets.push({
      title: `Burkoló – járólap: ${hallP ? `${hallP.manufacturer} ${hallP.name}${hallP.size ? ` (${hallP.size.l} × ${hallP.size.w} mm)` : ''}` : 'nincs termék'}`,
      cols: ['Helyiség', 'Nettó (m²)', `Rendelés (m², +${Math.round((ASSUME.floorWaste - 1) * 100)} %)`, 'Lábazat (fm)'],
      rows: [...tileRows, ['Összesen', dec(tileArea), dec(tileArea * ASSUME.floorWaste), dec(m(tileSkirt))]],
      num: [1, 2, 3],
      notes: ['Lábazat: a falmenti hossz az ajtók, átjárók és a megmaradó gardrób nélkül. Ragasztó, fuga, alapozó: a gyártó kiadóssága szerint (m² alapján); az aljzat állapota helyszíni felmérés.'],
    });
  else if (v.hallFloor && hallP?.existing)
    sheets.push({ title: 'Burkoló – járólap', cols: ['Helyiség', 'Megjegyzés'], rows: [['előszoba, közlekedő', `a meglévő ${hallP.name.toLowerCase()} marad – nincs új burkolás`]] });
  if (floorArea > 0)
    sheets.push({
      title: mainP?.existing ? `Padló – a meglévő ${mainP.name.toLowerCase()} marad` : `Padlóburkoló – ${mainP ? `${mainP.manufacturer} ${mainP.name} (${mainP.type})` : `kézi szín ${v.floor.tone} (nincs termék)`}`,
      cols: ['Helyiség', 'Nettó (m²)', mainP?.existing ? '–' : `Rendelés (m², +${Math.round((ASSUME.floorWaste - 1) * 100)} %)`, 'Szegélyléc (fm)'],
      rows: [...floorRows, ['Összesen', dec(floorArea), mainP?.existing ? '–' : dec(floorArea * ASSUME.floorWaste), dec(m(floorSkirt))]],
      num: [1, 2, 3],
      notes: [
        mainP?.existing
          ? 'A meglévő padló marad; a szegélyléc cseréje a választott szegélyhez igazodik.'
          : `Alátét: a nettó területtel; szegélyléc: ${v.skirting.h} mm, a falmenti hossz az ajtók, átjárók és a megmaradó gardrób nélkül (sarokvágás miatt +5–10 % javasolt). A lerakás iránya és mintája a változaté.`,
      ],
    });
  if (profRows.length)
    sheets.push({
      title: 'Profilok és küszöbök',
      cols: ['Nyílás', 'Hol', 'Szélesség (m)', 'Csatlakozás', 'Teendő'],
      rows: profRows,
      num: [2],
      notes: ['A nyílásszélesség a falnyílásé (a modellből); a profil hossza a tok belméretéhez igazodik.'],
    });

  // Függöny: sín- és lapszám a bevásárlólistából
  const c = findCurtain(v.products?.curtain);
  if (c && v.curtain.on) sheets.push({ title: 'Függöny', cols: ['Termék', 'Megjegyzés'], rows: [[`${c.store}: ${c.name}, ${c.colorName}`, 'a lapszám és a mennyiség a Termékek lapon (kétszeres ráncolással)']] });
  return sheets;
}

// ---------------------------------------------------------------------------
// Ajtók nyílásonként

/** Balos / jobbos (DIN): abból az irányból nézve, amerre az ajtó nyílik (magunk felé húzva), a zsanér bal vagy jobb oldalon. */
function handedness(o: Opening): 'balos' | 'jobbos' | null {
  if (!o.leaf) return null;
  // a helyiségből a falra nézve: z0 és x1 falon a fal menti irány (offset) jobbra nő, z1 és x0 falon balra
  const startIsLeft = o.wall === 'z0' || o.wall === 'x1';
  const hingeLeft = (o.leaf.hinge === 'start') === startIsLeft;
  // ha a lap a túloldalra nyílik, onnan nézve fordított
  return hingeLeft !== !!o.leaf.away ? 'balos' : 'jobbos';
}

export function doorSchedule(v: Variant, choices: Record<string, string>): Sheet {
  const d = findDoor(v.products?.door);
  const rows: (string | number)[][] = [];
  for (const [id, list] of openingRooms()) {
    if (list[0].o.kind !== 'door') continue;
    // a mérvadó adat abból a helyiségből, amerre a lap nyílik
    const main = list.find((x) => x.o.leaf && !x.o.leaf.away) ?? list[0];
    const { o, room } = main;
    const other = list.find((x) => x !== main)?.room.name ?? UNMODELLED[id] ?? '';
    const size = `${o.width.v} × ${o.height.v} (${o.width.s}/${o.height.s})`;
    const leaf = o.leaf ? `${o.leaf.width.v} × ${o.leaf.height.v}` : '–';
    const hand = handedness(o);
    const opens = o.leaf ? `${o.leaf.away ? other || 'a túloldal' : room.name} felé; ${hand}` : '–';
    let todo: string;
    if (o.leaf?.fixed) todo = 'marad (nem része a beltéri ajtócserének)';
    else if (o.leaf?.optional) todo = v.doorLeafOptional ? 'új ajtólap (opcionális, a változatban bekapcsolva)' : 'opcionális új ajtólap – a változatban nincs';
    else if (o.leaf) todo = 'ajtócsere';
    else if (o.coverGroup) {
      const g = CHOICE_GROUPS.find((x) => x.id === o.coverGroup);
      todo = `takarás: ${g?.options.find((x) => x.id === (choices[o.coverGroup!] ?? g.default))?.label ?? '–'}`;
    } else todo = 'ajtólap nélkül (nyitott tok)';
    const needsProduct = !!o.leaf && !o.leaf.fixed && (!o.leaf.optional || v.doorLeafOptional);
    rows.push([
      id,
      list.map((x) => x.room.name).join(' – ') + (list.length === 1 && UNMODELLED[id] ? ` – ${UNMODELLED[id]}` : ''),
      o.label,
      size,
      leaf,
      opens,
      todo,
      needsProduct ? (d ? doorName(d) : `kézi szín ${v.door}`) : '',
      o.note ?? '',
    ]);
  }
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const n = rows.filter((r) => r[7]).length;
  return {
    title: `Ajtók nyílásonként – ${n} ajtólap a változat ajtajával${d?.price ? ` (${d.price.split(' (')[0]} / db)` : ''}`,
    cols: ['Azonosító', 'Helyiségek', 'Megnevezés', 'Falnyílás sz × m (mm, státusz)', 'Ajtólap sz × m (mm)', 'Nyílik', 'Teendő', 'Termék', 'Megjegyzés'],
    rows,
    notes: [
      'Balos / jobbos: abból az irányból nézve, amerre az ajtó nyílik (magunk felé húzva), a zsanér a bal vagy a jobb oldalon. A modell zsanéroldala több ajtónál fotóbecslés vagy feltételezés (lásd a megjegyzést) – gyártás előtt helyszíni felmérés kell.',
      'Státusz: M = mért, D = levezetett, S = szkennelt, A = feltételezés. A „nyitott tok” és az ajtólap nélküli átjárók a modell jelenlegi állapota (ND-004 ajánlás), nem végleges döntés.',
    ],
  };
}

// ---------------------------------------------------------------------------
// Költségkeret

/** A projekt keretszámai (handoff 2. fejezet, tervezési becslések). */
export const BUDGET = {
  cap: 10_000_000,
  electric: [2_000_000, 2_500_000] as [number, number],
  trades: [2_000_000, 2_500_000] as [number, number],
  products: 5_000_000,
  source: 'Lakasfelujitas_handoff_aktualis.txt, 2. Költségkeret (tervezési becslések, ajánlatokkal pontosítandók)',
};

export const COST_GROUPS = ['Felületek', 'Ajtók', 'Függöny', 'Lámpák', 'Bútor'] as const;
export type CostGroup = (typeof COST_GROUPS)[number];
const GROUP_OF: Record<string, CostGroup> = {
  Padló: 'Felületek',
  'Falfestés (alapszín)': 'Felületek',
  'Kiemelt fal': 'Felületek',
  Mennyezet: 'Felületek',
  Falpanel: 'Felületek',
  'Beltéri ajtó': 'Ajtók',
  Függöny: 'Függöny',
  'Függöny – áttetsző': 'Függöny',
  Lámpa: 'Lámpák',
  Izzó: 'Lámpák',
  Bútor: 'Bútor',
  'Akusztikus falpanel': 'Bútor',
};

export interface VariantCost {
  v: Variant;
  groups: Record<CostGroup, number>;
  total: number;
  /** Ár nélküli sorok száma (a becslés ennyivel alulbecsül). */
  missing: number;
}

export function costOf(rows: ShoppingRow[], v: Variant): VariantCost {
  const groups = Object.fromEntries(COST_GROUPS.map((g) => [g, 0])) as Record<CostGroup, number>;
  let missing = 0;
  for (const r of rows) {
    const g = GROUP_OF[r.category];
    if (g) groups[g] += r.total ?? 0;
    if (r.total === undefined && r.qty !== '–') missing++;
  }
  return { v, groups, total: shoppingTotal(rows), missing };
}

/**
 * Egy változat becsült anyagköltsége a saját világítási tervével és a hozzá illő bútorokkal (a választóban
 * ugyanez töltődik be); az aktív változatnál a tényleges beállításokkal számol a hívó.
 */
export function variantCost(v: Variant, plans: LightPlan[], choices: Record<string, string>): VariantCost {
  const plan = plans.find((p) => p.id === v.lightPlanId);
  const ch = { ...choices, ...(v.choices ?? {}) };
  return costOf(shoppingList(v, plan, ch, suggestFurniture(v).picks, []), v);
}

export const fmtFt = ft;
export const fmtM = (n: number) => `${dec(n / 1_000_000, 2)} M Ft`;

// ---------------------------------------------------------------------------
// Mintalista

export function sampleList(vs: Variant[]): Sheet {
  const rows = new Map<string, (string | number)[]>();
  const used = new Map<string, string[]>();
  const add = (key: string, row: (string | number)[], vname: string) => {
    if (!rows.has(key)) rows.set(key, row);
    used.set(key, [...(used.get(key) ?? []), vname]);
  };
  for (const v of vs) {
    const vn = v.name.split(' – ')[0];
    for (const [slot, id] of Object.entries(v.products ?? {})) {
      if (slot === 'floor' || slot === 'hallFloor') {
        const f = findFloor(id);
        if (!f) continue;
        if (f.existing) add(id, ['Padló', `meglévő ${f.name}`, f.type, '', '', 'megvan – nem kell minta'], vn);
        else add(id, [slot === 'floor' ? 'Padlóminta' : 'Járólapminta', `${f.manufacturer} ${f.name}`, [f.size && `${f.size.l} × ${f.size.w} mm`, f.type].filter(Boolean).join(', '), f.store, f.url, 'mintadarab vagy 1 doboz; nappali fényben, a falminta mellett nézni'], vn);
      } else if (slot === 'door') {
        const d = findDoor(id);
        if (d) add(id, ['Ajtóminta', doorName(d), d.decor ?? '', d.store, d.url, 'dekorminta vagy bemutatóterem; a padlóminta mellett'], vn);
      } else if (slot === 'curtain' || slot === 'sheer') {
        const c = findCurtain(id);
        if (c) add(id, ['Függönyminta', `${c.name}, ${c.colorName}`, c.article ?? '', c.store, c.url, 'anyagminta vagy áruházban megnézni, ablak előtt'], vn);
      } else {
        const p = findPaint(id);
        if (!p) continue;
        if (id.startsWith('panel-')) add(id, ['Falpanel-minta', `${p.brand} – ${p.name}`, p.line, p.brand, p.url, 'mintadarab; a padló mellett'], vn);
        else
          add(id, [
            'Festékteszter',
            `${p.brand} ${p.name}`,
            p.code ?? '',
            p.shopUrl ? 'OBI / festékbolt' : p.brand,
            p.shopUrl ?? p.url,
            p.line.startsWith('színkeverés') ? 'keverős szín: tesztert a boltban keveretni; A4-es lapra 2 réteg, több fényben' : 'teszter; A4-es lapra 2 réteg, több fényben',
          ], vn);
      }
    }
  }
  const order = ['Festékteszter', 'Falpanel-minta', 'Padlóminta', 'Járólapminta', 'Padló', 'Ajtóminta', 'Függönyminta'];
  const out = [...rows.entries()].map(([k, r]) => [...r.slice(0, 4), [...new Set(used.get(k))].join(', '), r[5], r[4]]);
  out.sort((a, b) => order.indexOf(String(a[0])) - order.indexOf(String(b[0])) || String(a[1]).localeCompare(String(b[1])));
  return {
    title: `Mintalista – ${vs.length} változat, ${out.length} minta`,
    cols: ['Minta', 'Termék', 'Kód / méret', 'Bolt', 'Változatok', 'Teendő', 'Link'],
    rows: out,
    notes: ['A képernyőszín és a katalógusszín is közelítés: döntés előtt a fizikai mintákat egymás mellett, a lakás fényében (nappal és este) érdemes megnézni.'],
  };
}
