import { useMemo, useState } from 'react';
import { DEFAULT_VARIANTS } from '../data/variants';
import { REMIX_LABEL, remixAudit, type RemixKey } from '../lib/remix';
import { fmtM, variantCost } from '../lib/reports';
import { captureVariants, useSnaps } from '../lib/snapshots';
import { elementValue } from '../lib/variantSummary';
import type { Variant } from '../model/types';
import { useStore } from '../store';
import { VariantOptions } from './VariantOptions';

// Összevetés és szavazás (2026-12-21, user): a kedvencekből szűkített lista; 2–4 (vagy több) változat egymás mellett,
// ugyanabból a nézőpontból, alatta elemenként a különbségek; páros szavazás („melyik tetszik jobban?”) név szerint – a
// szavazatok a konfigurációs fájllal küldhetők el, a „Visszajelzések átvétele” összesíti őket.

const ROWS: RemixKey[] = ['wall', 'accents', 'floor', 'hall', 'door', 'handle', 'skirting', 'curtain', 'light'];
const BUILTIN = new Set(DEFAULT_VARIANTS.map((v) => v.id));

const favNames = (v: Variant) =>
  Object.entries(v.feedback ?? {})
    .filter(([, f]) => f.fav)
    .map(([who]) => who);

/** Pontszám változatonként: győzelem 1, döntetlen ½, a lejátszott párok számához viszonyítva; név szerint is. */
export function voteScores(votes: Record<string, Record<string, { w: string }>>, ids: string[]) {
  const set = new Set(ids);
  const all = new Map(ids.map((id) => [id, { pts: 0, n: 0 }]));
  const byWho: Record<string, Map<string, { pts: number; n: number }>> = {};
  for (const [who, pairs] of Object.entries(votes)) {
    const mine = (byWho[who] = new Map(ids.map((id) => [id, { pts: 0, n: 0 }])));
    for (const [k, { w }] of Object.entries(pairs)) {
      const [a, b] = k.split('|');
      if (!set.has(a) || !set.has(b)) continue;
      for (const m of [all, mine])
        for (const x of [a, b]) {
          const e = m.get(x)!;
          e.n++;
          e.pts += w === '=' ? 0.5 : w === x ? 1 : 0;
        }
    }
  }
  return { all, byWho };
}

function Shortlist() {
  const s = useStore();
  const favs = s.variants.filter((v) => favNames(v).length);
  const [pick, setPick] = useState('');
  const list = s.shortlist.map((id) => s.variants.find((v) => v.id === id)).filter((v): v is Variant => !!v);
  return (
    <section className="shortlist no-print">
      <h3>Szűkített lista ({list.length})</h3>
      {!list.length && <p className="note">Jelöld a kedvenceidet (☆ Kedvenc a fejlécben), majd „Kedvencek hozzáadása” – vagy add hozzá a változatokat egyenként. 2–6 változat a legjobb.</p>}
      <ul>
        {list.map((v) => (
          <li key={v.id}>
            <span>
              {v.name}
              {favNames(v).length ? <small> ★ {favNames(v).join(', ')}</small> : null}
            </span>
            <button className="link-btn" onClick={() => s.setShortlist(s.shortlist.filter((x) => x !== v.id))} title="Kivétel a listából">
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        <select value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Változat hozzáadása…</option>
          <VariantOptions variants={s.variants.filter((v) => !s.shortlist.includes(v.id))} />
        </select>
        <button disabled={!pick} onClick={() => (s.setShortlist([...s.shortlist, pick]), setPick(''))}>
          Hozzáadás
        </button>
      </div>
      <div className="row">
        <button onClick={() => s.setShortlist([...s.shortlist, ...favs.map((v) => v.id)])} disabled={!favs.some((v) => !s.shortlist.includes(v.id))} title="Mindenki kedvencei (★)">
          Kedvencek hozzáadása ({favs.length})
        </button>
        <button onClick={() => s.setShortlist([...s.shortlist, s.activeId])} disabled={s.shortlist.includes(s.activeId)}>
          Az aktív változat
        </button>
        <button onClick={() => s.setShortlist([])} disabled={!list.length}>
          Lista ürítése
        </button>
      </div>
    </section>
  );
}

function SnapButton({ ids }: { ids: string[] }) {
  const busy = useSnaps((x) => x.busy);
  return (
    <button onClick={() => void captureVariants(ids)} disabled={!!busy || !ids.length} title="A változatok sorban betöltődnek a fő nézetbe, és mindegyikről kép készül a jelenlegi nézőpontból">
      {busy ?? `Képek készítése (${ids.length})`}
    </button>
  );
}

function Snapshot({ id }: { id: string }) {
  const img = useSnaps((x) => x.imgs[id]);
  return img ? (
    <figure className="snap">
      <img src={img.url} alt="" />
      <figcaption>{img.label}</figcaption>
    </figure>
  ) : (
    <div className="snap empty">nincs kép</div>
  );
}

function CompareTab({ list }: { list: Variant[] }) {
  const s = useStore();
  const planName = (id?: string) => s.lightPlans.find((p) => p.id === id)?.name ?? 'nincs';
  const costs = useMemo(() => new Map(list.map((v) => [v.id, variantCost(v, s.lightPlans, s.choices)])), [list, s.lightPlans, s.choices]);
  const { all } = voteScores(s.votes, list.map((v) => v.id));
  if (list.length < 2) return <p className="note">Az összevetéshez legalább két változat kell a szűkített listában.</p>;
  const cell = (k: RemixKey, v: Variant) => elementValue(k, v, planName(v.lightPlanId));
  return (
    <div className="table-wrap">
      <table className="cmp" style={{ ['--n' as string]: list.length }}>
        <thead>
          <tr>
            <th />
            {list.map((v) => (
              <th key={v.id}>
                <Snapshot id={v.id} />
                <div className="cmp-name">{v.name}</div>
                <div className="row no-print">
                  <button
                    onClick={() => {
                      s.setActive(v.id);
                      s.setOverlay(null);
                    }}
                  >
                    Megnyitás
                  </button>
                  <button onClick={() => s.setShortlist(s.shortlist.filter((x) => x !== v.id))}>Kivétel</button>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((k) => {
            const vals = list.map((v) => cell(k, v));
            if (vals.every((x) => !x.text)) return null;
            const same = vals.every((x) => x.text === vals[0].text);
            return (
              <tr key={k} className={same ? 'same' : 'diff'}>
                <th>
                  {REMIX_LABEL[k]}
                  {same ? '' : ' ≠'}
                </th>
                {vals.map((x, i) => (
                  <td key={i}>
                    {x.hex && <span className="nav-swatch" style={{ background: x.hex }} />} {x.text || '–'}
                  </td>
                ))}
              </tr>
            );
          })}
          <tr>
            <th>Anyagköltség (becslés)</th>
            {list.map((v) => {
              const c = costs.get(v.id)!;
              return (
                <td key={v.id} title={Object.entries(c.groups).map(([g, n]) => `${g}: ${Math.round(n / 1000)} e Ft`).join(' · ')}>
                  {fmtM(c.total)}
                </td>
              );
            })}
          </tr>
          <tr>
            <th>Arányszabályok</th>
            {list.map((v) => {
              const w = remixAudit(v);
              return (
                <td key={v.id} className={w.length ? 'warn-text' : ''}>
                  {w.length ? w.map((t, i) => <div key={i}>⚠ {t}</div>) : 'nincs figyelmeztetés'}
                </td>
              );
            })}
          </tr>
          <tr>
            <th>Kedvenc</th>
            {list.map((v) => (
              <td key={v.id}>{favNames(v).join(', ') || '–'}</td>
            ))}
          </tr>
          <tr>
            <th>Szavazás</th>
            {list.map((v) => {
              const e = all.get(v.id)!;
              return <td key={v.id}>{e.n ? `${Math.round((100 * e.pts) / e.n)} % (${e.n} pár)` : '–'}</td>;
            })}
          </tr>
          <tr>
            <th>Leírás</th>
            {list.map((v) => (
              <td key={v.id} className="cmp-note">
                {BUILTIN.has(v.id) ? v.note : (v.note ?? 'saját változat')}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function VoteTab({ list }: { list: Variant[] }) {
  const s = useStore();
  const me = s.viewerName.trim() || 'én';
  const mine = s.votes[me] ?? {};
  const [skipped, setSkipped] = useState<string[]>([]);
  const pairs = useMemo(() => {
    const out: [Variant, Variant][] = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) out.push([list[i], list[j]]);
    // váltakozó sorrend, hogy ne ugyanaz a változat jöjjön egymás után (determinisztikus keverés)
    return out.map((p, i) => ({ p, k: (i * 7919) % 104729 })).sort((a, b) => a.k - b.k).map((x, i) => (i % 2 ? ([x.p[1], x.p[0]] as [Variant, Variant]) : x.p));
  }, [list]);
  const key = (a: Variant, b: Variant) => [a.id, b.id].sort().join('|');
  const done = pairs.filter(([a, b]) => mine[key(a, b)]).length;
  const next = pairs.find(([a, b]) => !mine[key(a, b)] && !skipped.includes(key(a, b)));
  const { all, byWho } = voteScores(s.votes, list.map((v) => v.id));
  const people = Object.keys(byWho).filter((w) => [...byWho[w].values()].some((e) => e.n));
  const ranked = [...list].sort((a, b) => {
    const ea = all.get(a.id)!;
    const eb = all.get(b.id)!;
    return (eb.n ? eb.pts / eb.n : -1) - (ea.n ? ea.pts / ea.n : -1);
  });
  if (list.length < 2) return <p className="note">A szavazáshoz legalább két változat kell a szűkített listában.</p>;
  return (
    <>
      <div className="vote-head no-print">
        <input className="name-input" placeholder="A neved (a szavazatokhoz)" value={s.viewerName} onChange={(e) => s.setViewer({ viewerName: e.target.value })} />
        <span>
          {me}: {done} / {pairs.length} pár
        </span>
        {done > 0 && (
          <button
            onClick={() => {
              for (const [a, b] of pairs) s.vote(a.id, b.id, null);
              setSkipped([]);
            }}
          >
            Szavazataim törlése
          </button>
        )}
        {skipped.length > 0 && <button onClick={() => setSkipped([])}>Kihagyottak újra ({skipped.length})</button>}
      </div>
      {next ? (
        <div className="vote-pair no-print">
          {next.map((v, i) => (
            <div key={v.id} className="vote-side">
              <Snapshot id={v.id} />
              <b>{v.name}</b>
              <button className="primary" onClick={() => s.vote(next[0].id, next[1].id, v.id)}>
                {i === 0 ? '◀ Ez tetszik jobban' : 'Ez tetszik jobban ▶'}
              </button>
            </div>
          ))}
          <div className="vote-mid">
            <button onClick={() => s.vote(next[0].id, next[1].id, '=')}>Egyformán</button>
            <button onClick={() => setSkipped([...skipped, key(next[0], next[1])])}>Kihagyom</button>
          </div>
        </div>
      ) : (
        <p className="note">
          {done === pairs.length ? 'Minden párra szavaztál. ' : ''}A szavazatok a konfigurációs fájllal küldhetők el (Továbbiak fül → Konfiguráció mentése); a „Visszajelzések átvétele
          fájlból” összesíti a családtagokét.
        </p>
      )}
      <section className="sheet">
        <h3>Rangsor ({people.length} szavazó)</h3>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Változat</th>
              <th className="num">Összesen</th>
              {people.map((w) => (
                <th key={w} className="num">
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranked.map((v, i) => {
              const e = all.get(v.id)!;
              return (
                <tr key={v.id}>
                  <td>{i + 1}.</td>
                  <td>{v.name}</td>
                  <td className="num">{e.n ? `${Math.round((100 * e.pts) / e.n)} % (${e.n})` : '–'}</td>
                  {people.map((w) => {
                    const x = byWho[w].get(v.id)!;
                    return (
                      <td key={w} className="num">
                        {x.n ? `${Math.round((100 * x.pts) / x.n)} %` : '–'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="note">Pontozás: párosonként a jobbnak ítélt 1 pontot kap, az egyforma ½-et; a százalék a lejátszott párokhoz viszonyít. Csak a szűkített lista változatai számítanak.</p>
      </section>
    </>
  );
}

export function CompareBody({ tab }: { tab: 'compare' | 'vote' }) {
  const s = useStore();
  const list = s.shortlist.map((id) => s.variants.find((v) => v.id === id)).filter((v): v is Variant => !!v);
  const imgs = useSnaps((x) => x.imgs);
  const missing = list.filter((v) => !imgs[v.id]).map((v) => v.id);
  return (
    <div className="compare">
      <Shortlist />
      <div className="compare-main">
        <div className="report-head">
          <div>
            <h2>{tab === 'compare' ? 'Összevetés' : 'Páros szavazás'}</h2>
            <p className="note">
              {tab === 'compare'
                ? 'A szűkített lista változatai egymás mellett; a ≠ jelű sorokban térnek el. A képek a fő nézet jelenlegi helyiségéből és nézőpontjából készülnek (a változat saját bútoraival és világításával).'
                : 'Két változat egymás mellett: melyik tetszik jobban? Minden pár egyszer jön; a rangsor a szavazatokból áll össze.'}
            </p>
          </div>
          <div className="row no-print">
            <SnapButton ids={missing.length ? missing : list.map((v) => v.id)} />
            {tab === 'compare' && <button onClick={() => window.print()}>Nyomtatás</button>}
          </div>
        </div>
        {tab === 'compare' ? <CompareTab list={list} /> : <VoteTab list={list} />}
      </div>
    </div>
  );
}
