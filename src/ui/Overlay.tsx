import { useEffect } from 'react';
import { useStore, type OverlayId } from '../store';
import { CompareBody } from './Compare';
import { REPORT_TABS, ReportBody } from './Reports';

// Teljes képernyős lap a 3D nézet fölött (2026-12-21): Összevetés és szavazás, illetve a Kimutatások. Esc: bezárás.

const COMPARE_TABS: { id: OverlayId; label: string; hint?: string }[] = [
  { id: 'compare', label: 'Összevetés', hint: 'A szűkített lista változatai egymás mellett' },
  { id: 'vote', label: 'Szavazás', hint: 'Páros szavazás: melyik tetszik jobban?' },
];

export function Overlay() {
  const o = useStore((s) => s.overlay);
  const setOverlay = useStore((s) => s.setOverlay);
  const details = useStore((s) => s.details);
  useEffect(() => {
    if (!o) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOverlay(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [o, setOverlay]);
  if (!o) return null;
  const compare = o === 'compare' || o === 'vote';
  const tabs = compare ? COMPARE_TABS : REPORT_TABS.filter((t) => !t.details || details);
  return (
    <div className="overlay" role="dialog" aria-label={compare ? 'Összevetés' : 'Kimutatások'}>
      <header className="ov-head no-print">
        <b>{compare ? 'Választás' : 'Kimutatások'}</b>
        <nav>
          {tabs.map((t) => (
            <button key={t.id} className={t.id === o ? 'on' : ''} onClick={() => setOverlay(t.id)} title={t.hint}>
              {t.label}
            </button>
          ))}
        </nav>
        <button className="ov-close" onClick={() => setOverlay(null)} title="Vissza a 3D nézethez (Esc)">
          Bezárás ✕
        </button>
      </header>
      <div className="ov-body">{compare ? <CompareBody tab={o as 'compare' | 'vote'} /> : <ReportBody tab={o} />}</div>
    </div>
  );
}
