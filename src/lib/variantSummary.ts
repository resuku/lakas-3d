import { findCurtain, findDoor, findFloor, findPaint } from '../data/products';
import type { Variant } from '../model/types';
import type { RemixKey } from './remix';

// Egy változat elemeinek rövid leírása (Hozzáillő panel, összevetés): szín és terméknév elemenként.

export const HANDLE = { steel: 'inox', black: 'fekete', brass: 'sárgaréz' } as const;
export const SKIRT = { wall: 'falszínű', door: 'ajtószínű', white: 'fehér' } as const;

export function elementValue(k: RemixKey, v: Variant, planName: string): { hex?: string; text: string } {
  const p = v.products ?? {};
  switch (k) {
    case 'wall':
      return { hex: v.wall, text: findPaint(p.wall)?.name ?? v.wall };
    case 'accents': {
      const keys = Object.keys(v.accents);
      return { hex: v.accents[keys[0]], text: keys.map((x) => findPaint(p[`accent:${x}`])?.name ?? v.accents[x]).join(', ') };
    }
    case 'floor': {
      const f = findFloor(p.floor);
      return { hex: v.floor.tone, text: f ? (f.existing ? `meglévő ${f.name.toLowerCase()}` : f.name) : v.floor.tone };
    }
    case 'hall':
      return { hex: v.hallFloor?.tone, text: findFloor(p.hallFloor)?.name ?? v.hallFloor?.tone ?? '' };
    case 'door':
      return { hex: v.door, text: findDoor(p.door)?.name ?? v.door };
    case 'handle':
      return { text: HANDLE[v.handle ?? 'steel'] };
    case 'skirting':
      return { text: `${v.skirting.h} mm, ${SKIRT[v.skirting.mode]}` };
    case 'curtain':
      return { hex: v.curtain.color, text: findCurtain(p.curtain)?.name ?? v.curtain.color };
    case 'light':
      return { text: planName };
  }
}
