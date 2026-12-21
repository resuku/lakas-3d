import type { ElecPoint, LightPlan, Room, WallId } from '../model/types';
import { ELEC_COLOR, ELEC_STATE_LABEL, elecColor } from './electrical';
import { FIXTURE_LABEL } from './fixtures';

// Villanyszerelői pontlista (2026-12-21): helyiségenként a napló villamos pontjai és az aktív világítási terv lámpáinak
// kiállásai, a falsarkoktól mért hellyel és magassággal; a felülnézeti rajz (ui/ElectricalSheet.tsx) ugyanezt mutatja.

export interface ElecRow {
  id: string;
  what: string;
  state: string;
  /** Rajzhoz: hely a helyiség rendszerében (mm) és a jel színe. */
  x: number;
  z: number;
  color: string;
  where: string;
  pos: string;
  height: string;
  note: string;
  /** A sor forrása: a napló (meglévő / tervezett pont) vagy a világítási terv (javaslat). */
  from: 'napló' | 'terv';
}

/** Melyik saroktól mérjük a fal menti távolságot: z-falon az x0 fal, x-falon a z0 fal felőli saroktól. */
export const cornerOf = (r: Room, w: WallId) => (w === 'z0' || w === 'z1' ? r.walls.x0.name : r.walls.z0.name);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function onWall(r: Room, w: WallId, a: number): [number, number] {
  const X = r.size.x.v;
  const Z = r.size.z.v;
  return w === 'z0' ? [a, 0] : w === 'z1' ? [a, Z] : w === 'x0' ? [0, a] : [X, a];
}

/** Falra vetítés: a legközelebbi fal és a fal menti hely (mm). */
function nearestWall(r: Room, x: number, z: number): { w: WallId; a: number; d: number } {
  const X = r.size.x.v;
  const Z = r.size.z.v;
  const c: { w: WallId; a: number; d: number }[] = [
    { w: 'z0', a: x, d: z },
    { w: 'z1', a: x, d: Z - z },
    { w: 'x0', a: z, d: x },
    { w: 'x1', a: z, d: X - x },
  ];
  return c.reduce((a, b) => (b.d < a.d ? b : a));
}

const fmt = (n: number) => `${Math.round(n)}`;
const status = (s?: string) => (s && s !== 'M' ? ` (${s})` : '');

function pointPos(r: Room, p: ElecPoint): { x: number; z: number; where: string; pos: string } | null {
  if (p.wall && p.a) {
    const [x, z] = onWall(r, p.wall, p.a.v);
    return { x, z, where: r.walls[p.wall].name, pos: `${fmt(p.a.v)}${status(p.a.s)} a(z) ${lower(cornerOf(r, p.wall))} felőli saroktól` };
  }
  if (p.light) {
    const l = r.ceilingLights.find((c) => c.id === p.light);
    if (l) return { x: l.x.v, z: l.z.v, where: 'mennyezet', pos: `${fmt(l.x.v)}${status(l.x.s)} a(z) ${lower(r.walls.x0.name)}tól, ${fmt(l.z.v)}${status(l.z.s)} a(z) ${lower(r.walls.z0.name)}tól` };
  }
  return null;
}

export function elecRows(r: Room, plan: LightPlan | undefined): ElecRow[] {
  const rows: ElecRow[] = [];
  const pts = r.electrical ?? [];
  for (const p of pts) {
    const pos = pointPos(r, p);
    rows.push({
      id: p.id,
      what: `${p.label}${p.gang && p.gang > 1 ? ` (${p.gang}×)` : ''}`,
      state: ELEC_STATE_LABEL[p.state],
      x: pos?.x ?? 0,
      z: pos?.z ?? 0,
      color: elecColor(p),
      where: pos?.where ?? '–',
      pos: pos?.pos ?? 'nincs rögzítve',
      height: p.y ? `${fmt(p.y.v)}${status(p.y.s)} ${p.yTo === 'bottom' ? '(alsó él)' : '(közép)'}` : p.light ? 'mennyezet' : '–',
      note: [p.ref ? `${p.ref.v.v} mm ${p.ref.from}` : '', p.note ?? ''].filter(Boolean).join('; '),
      from: 'napló',
    });
  }
  // a világítási terv lámpái: mennyezeti és fali kiállás; álló- és asztali lámpához a legközelebbi dugalj
  const ceilingPts = pts.flatMap((p) => (p.kind === 'ceiling' ? [{ p, pos: pointPos(r, p) }] : [])).filter((x) => x.pos);
  const sockets = pts.flatMap((p) => (p.kind === 'socket' && p.state !== 'disused' ? [{ p, pos: pointPos(r, p) }] : [])).filter((x) => x.pos);
  for (const f of plan?.rooms[r.id] ?? []) {
    const label = `${f.label ?? FIXTURE_LABEL[f.type]} (${FIXTURE_LABEL[f.type].toLowerCase()})`;
    const ceilingPos = `${fmt(f.x)} a(z) ${lower(r.walls.x0.name)}tól, ${fmt(f.z)} a(z) ${lower(r.walls.z0.name)}tól`;
    if (f.type === 'pendant' || f.type === 'ceiling' || f.type === 'track') {
      const same = ceilingPts.find((c) => Math.hypot(c.pos!.x - f.x, c.pos!.z - f.z) < 200);
      rows.push({
        id: `${plan!.name.split(' – ')[0]}/${f.id}`,
        what: `Mennyezeti kiállás – ${label}`,
        state: same ? `a(z) ${same.p.id} helyén` : 'javasolt (terv)',
        x: f.x,
        z: f.z,
        color: same ? ELEC_COLOR.light : ELEC_COLOR.new,
        where: 'mennyezet',
        pos: ceilingPos,
        height: f.type === 'pendant' && f.y ? `bura alja ${fmt(f.y)}` : 'mennyezet',
        note: f.type === 'track' ? `sín, ${f.rot === 90 ? 'a(z) ' + lower(r.walls.x0.name) + 'lal párhuzamosan' : 'a(z) ' + lower(r.walls.z0.name) + 'lal párhuzamosan'}; a betáp a sín végén vagy közepén (a termék szerint)` : '',
        from: 'terv',
      });
    } else if (f.type === 'wall') {
      const nw = nearestWall(r, f.x, f.z);
      rows.push({
        id: `${plan!.name.split(' – ')[0]}/${f.id}`,
        what: `Fali lámpa – ${label}`,
        state: 'javasolt (terv)',
        x: f.x,
        z: f.z,
        color: ELEC_COLOR.new,
        where: r.walls[nw.w].name,
        pos: `${fmt(nw.a)} a(z) ${lower(cornerOf(r, nw.w))} felőli saroktól`,
        height: f.y ? `lámpafej ${fmt(f.y)}` : '–',
        note: 'fali kiállás vagy dugaljról (a lámpa csatlakozója szerint); a kapcsolás módja nyitott',
        from: 'terv',
      });
    } else {
      const near = sockets.map((s) => ({ s, d: Math.hypot(s.pos!.x - f.x, s.pos!.z - f.z) })).sort((a, b) => a.d - b.d)[0];
      rows.push({
        id: `${plan!.name.split(' – ')[0]}/${f.id}`,
        what: `${label} – dugaljról`,
        state: 'javasolt (terv)',
        x: f.x,
        z: f.z,
        color: ELEC_COLOR.socket,
        where: 'padló / bútor',
        pos: ceilingPos,
        height: '–',
        note: near ? `legközelebbi dugalj: ${near.s.p.id}, kb. ${(near.d / 1000).toFixed(1).replace('.', ',')} m` : 'a helyiségben nincs rögzített dugalj – új dugalj kell a közelébe',
        from: 'terv',
      });
    }
  }
  return rows;
}
