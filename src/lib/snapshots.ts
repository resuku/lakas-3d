import { create } from 'zustand';
import { useStore } from '../store';

// Összevetés és szavazás: a változatok képe ugyanabból a nézőpontból (2026-12-21). A változatot sorban betöltjük a fő
// nézetbe (a hozzá illő bútorral és világítással, ahogy a választó is tenné), kivárjuk a rajzolást, és a vásznat képként
// eltesszük; utána minden beállítás visszaáll. A képek csak a memóriában vannak (oldalfrissítéskor elvesznek).

export interface Snap {
  url: string;
  /** Milyen nézetből készült (helyiség, idő) – a képaláíráshoz. */
  label: string;
}

interface SnapState {
  imgs: Record<string, Snap>;
  busy: string | null;
}

export const useSnaps = create<SnapState>(() => ({ imgs: {}, busy: null }));

const RESTORE = ['activeId', 'activeSubId', 'furniturePicks', 'activePlanId', 'lampsOff', 'choices', 'decor', 'selectedDecor'] as const;

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function captureVariants(ids: string[]) {
  if (useSnaps.getState().busy || !ids.length) return;
  const st = useStore.getState();
  const keep = Object.fromEntries(RESTORE.map((k) => [k, st[k]]));
  const room = st.whole ? 'teljes lakás' : (document.querySelector('.room-tabs .on')?.textContent ?? st.roomId);
  const label = `${room}, ${new Date().toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}`;
  try {
    for (const [i, id] of ids.entries()) {
      useSnaps.setState({ busy: `Kép ${i + 1} / ${ids.length}…` });
      useStore.getState().setActive(id);
      // a rajzolás és a textúrák betöltése
      for (let f = 0; f < 4; f++) await frame();
      await sleep(900);
      for (let f = 0; f < 2; f++) await frame();
      const c = document.querySelector<HTMLCanvasElement>('.viewport canvas');
      if (!c) break;
      const url = c.toDataURL('image/jpeg', 0.86);
      useSnaps.setState((s) => ({ imgs: { ...s.imgs, [id]: { url, label } } }));
    }
  } finally {
    useStore.setState(keep);
    useSnaps.setState({ busy: null });
  }
}
