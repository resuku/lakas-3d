import { useMemo, useState, type ReactNode } from 'react';
import { getRoom, ROOMS } from '../data/rooms';
import { CATALOG_CHECKED, COLOR_SOURCE_LABEL, CURTAIN_TYPE_LABEL, DOOR_STYLE_LABEL, usedProducts } from '../data/products';
import { runChecks } from '../lib/checks';
import { cornerOf, elecRows } from '../lib/elecList';
import { ELEC_LEGEND } from '../lib/electrical';
import { FIXTURE_LABEL, LAMPS_CHECKED, findLamp, fixtureSpec } from '../lib/fixtures';
import { BUDGET, COST_GROUPS, costOf, doorSchedule, fmtFt, fmtM, sampleList, sheetsCsv, takeoff, variantCost, type Sheet, type VariantCost } from '../lib/reports';
import { shoppingCsv, shoppingList, shoppingTotal } from '../lib/shopping';
import { collectVals, STATUS_INFO } from '../lib/status';
import type { Room, Variant } from '../model/types';
import { useActivePlan, useStore, useVariant, type OverlayId } from '../store';
import { Segmented } from './controls';
import { download } from './files';

// Kimutatások (2026-12-21, user): a korábbi alsó panel (termékek, bevásárlólista, ellenőrzések, adatok) és az
// ajánlatkéréshez szükséges lapok (anyagkiírás, ajtók, költségkeret, mintalista, villanyszerelői pontlista) külön,
// teljes képernyős nézetben – a fő nézetben nincs belőlük semmi. Nyomtatható, és a táblák CSV-be menthetők.

export const REPORT_TABS: { id: OverlayId; label: string; hint: string; details?: boolean }[] = [
  { id: 'products', label: 'Termékek', hint: 'A változat termékei és a bevásárlólista (CSV)' },
  { id: 'takeoff', label: 'Anyagkiírás', hint: 'Szakmánként: festő, burkoló, padló, profilok – ajánlatkéréshez' },
  { id: 'doors', label: 'Ajtók', hint: 'Nyílásonként: méret, nyitásirány, teendő, termék' },
  { id: 'budget', label: 'Költségkeret', hint: 'A 10 M Ft-os keret és a változatok becsült anyagköltsége' },
  { id: 'samples', label: 'Mintalista', hint: 'Festékteszterek, padló-, ajtó- és függönyminták a szűkített listához' },
  { id: 'electrical', label: 'Villanyszerelői pontlista', hint: 'Helyiségenként a pontok helye és magassága, nyomtatható' },
  { id: 'checks', label: 'Ellenőrzések', hint: 'A modell ellenőrzései az aktuális helyiségben', details: true },
  { id: 'data', label: 'Adatok és források', hint: 'A helyiség méretei, státusza és naplóforrása', details: true },
];

const today = () => new Date().toISOString().slice(0, 10);
const fileName = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase();

/** Táblázat a kimutatásban (képernyőn és nyomtatásban). */
export function SheetTable({ sheet }: { sheet: Sheet }) {
  return (
    <section className="sheet">
      <h3>{sheet.title}</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {sheet.cols.map((c, i) => (
                <th key={i} className={sheet.num?.includes(i) ? 'num' : ''}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((r, i) => (
              <tr key={i} className={r[0] === 'Összesen' ? 'total' : ''}>
                {r.map((c, j) => (
                  <td key={j} className={sheet.num?.includes(j) ? 'num' : ''}>
                    {typeof c === 'string' && /^https?:\/\//.test(c) ? (
                      <a href={c} target="_blank" rel="noreferrer">
                        megnyitás
                      </a>
                    ) : (
                      c
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sheet.notes?.map((n, i) => (
        <p key={i} className="note">
          {n}
        </p>
      ))}
    </section>
  );
}

/** A lap fejléce: cím (nyomtatásban is), nyomtatás és CSV. */
function ReportHead({ title, sub, csv, children }: { title: string; sub?: string; csv?: () => void; children?: ReactNode }) {
  return (
    <div className="report-head">
      <div>
        <h2>{title}</h2>
        {sub && <p className="note">{sub}</p>}
      </div>
      <div className="row no-print">
        {children}
        {csv && <button onClick={csv}>CSV mentése</button>}
        <button onClick={() => window.print()}>Nyomtatás</button>
      </div>
    </div>
  );
}

function saveSheets(title: string, sheets: Sheet[]) {
  download(`lakas-3d-${fileName(title)}-${today()}.csv`, new Blob([sheetsCsv(`Lakás 3D – ${title} (${today()}, becslés)`, sheets)], { type: 'text/csv;charset=utf-8' }));
}

// ---------------------------------------------------------------------------

function ProductsTab({ v }: { v: Variant }) {
  const choices = useStore((s) => s.choices);
  const furnishOn = useStore((s) => s.layers.furniture);
  const picks = useStore((s) => s.furniturePicks);
  const furnish = furnishOn ? picks : null;
  const decorOn = useStore((s) => s.layers.decor);
  const decorItems = useStore((s) => s.decor);
  const plan = useActivePlan();
  const light = useStore((s) => s.light);
  const used = useMemo(() => usedProducts(v, Object.fromEntries(ROOMS.map((r) => [r.id, r]))), [v]);
  const lamps = useMemo(
    () => ROOMS.flatMap((r) => (plan?.rooms[r.id] ?? []).filter((f) => findLamp(f.productId)).map((f) => ({ room: r, f, p: findLamp(f.productId)!, spec: fixtureSpec(f, light) }))),
    [plan, light],
  );
  const shopping = useMemo(() => shoppingList(v, plan, choices, furnish, decorOn ? decorItems : []), [v, plan, choices, furnish, decorOn, decorItems]);
  const total = shoppingTotal(shopping);
  const furniture = shopping.filter((r) => r.category === 'Bútor' || r.category === 'Akusztikus falpanel');
  const saveCsv = () => {
    const title = `Lakás 3D – bevásárlólista: ${v.name}${plan ? `, ${plan.name}` : ''} (${today()}, becslés)`;
    download(`lakas-3d-bevasarlolista-${v.id}.csv`, new Blob([shoppingCsv(shopping, title)], { type: 'text/csv;charset=utf-8' }));
  };
  return (
    <>
      <ReportHead
        title={`Termékek – ${v.name}`}
        sub={`${plan ? `Világítás: ${plan.name}. ` : ''}Becsült anyagköltség: kb. ${Math.round(total / 1000).toLocaleString('hu-HU')} ezer Ft (munkadíj nélkül).`}
        csv={saveCsv}
      />
      {used.length === 0 ? (
        <p className="note">Ebben a változatban nincs katalógustermék. A Felületek fülön egy sorra kattintva a katalógusból választhatsz valós festéket, padlót, ajtót és függönyt.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Felület</th>
                <th>Termék</th>
                <th>Kód / méret</th>
                <th>Modellszín</th>
                <th>Ár</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {used.map((u) => {
                const { paint: p, floor: f, door: d, curtain: c } = u;
                const item = p ?? f ?? d ?? c;
                const name = p
                  ? `${p.brand} ${p.line} – ${p.name}`
                  : f
                    ? f.existing
                      ? `Meglévő ${f.name} – megmarad`
                      : `${f.store}: ${f.manufacturer} ${f.name}`
                    : d
                      ? `${d.store}: ${d.manufacturer} ${d.line} – ${d.name}`
                      : c
                        ? `${c.store}: ${c.name}, ${c.colorName}`
                        : 'ismeretlen termék';
                const spec = p
                  ? p.code
                  : f
                    ? `${f.size ? `${f.size.l} × ${f.size.w}${f.size.t ? ` × ${f.size.t}` : ''} mm, ` : ''}${f.type}${f.wear ? `, ${f.wear}` : ''}`
                    : d
                      ? [d.decor, DOOR_STYLE_LABEL[d.style], d.surface].filter(Boolean).join(', ')
                      : c
                        ? [CURTAIN_TYPE_LABEL[c.type], c.size && `${c.size.w} × ${c.size.l} cm`, c.pack, c.article].filter(Boolean).join(', ')
                        : '';
                return (
                  <tr key={u.slot}>
                    <td>{u.label}</td>
                    <td>{name}</td>
                    <td>{spec}</td>
                    <td>
                      {item && (
                        <>
                          <span className="status" style={{ background: item.hex }}>
                            &nbsp;&nbsp;
                          </span>{' '}
                          {item.hex} <small>({COLOR_SOURCE_LABEL[item.hexSource]})</small>
                        </>
                      )}
                    </td>
                    <td>{item?.price ?? '–'}</td>
                    <td>
                      {item && (p?.shopUrl ?? item.url) && (
                        <a href={p?.shopUrl ?? item.url} target="_blank" rel="noreferrer">
                          megnyitás
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {lamps.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Lámpa ({plan?.name})</th>
                <th>Termék</th>
                <th>Méret</th>
                <th>Fényáram</th>
                <th>Ár</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {lamps.map(({ room: r, f, p, spec }) => (
                <tr key={`${r.id}.${f.id}`}>
                  <td>
                    {r.name} – {f.label ?? FIXTURE_LABEL[f.type]}
                  </td>
                  <td>
                    {p.store}: {p.brand ? `${p.brand} ` : ''}
                    {p.name}
                    {p.colorName ? `, ${p.colorName}` : ''}
                  </td>
                  <td>{[p.size.d && `Ø ${p.size.d}`, p.size.h && `m ${p.size.h}`, p.size.l && `h ${p.size.l}`].filter(Boolean).join(' · ')} mm</td>
                  <td>
                    {Math.round(spec.lm)} lm{spec.lmSource === 'bulb' ? ` (${p.socket?.count}× ${p.socket?.type} izzóval)` : ''}
                    {spec.K ? `, ${spec.K} K` : ''}
                  </td>
                  <td>{p.price ?? '–'}</td>
                  <td>
                    <a href={p.url} target="_blank" rel="noreferrer">
                      megnyitás
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {furniture.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bútor (berendezési javaslat)</th>
                <th>Termék</th>
                <th>Méret</th>
                <th>Db</th>
                <th>Ár</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {furniture.map((r) => (
                <tr key={r.place}>
                  <td>{r.place}</td>
                  <td>
                    {r.store}: {r.product}
                  </td>
                  <td>{r.spec}</td>
                  <td>{r.qty}</td>
                  <td>{r.unitPrice || '–'}</td>
                  <td>
                    <a href={r.url} target="_blank" rel="noreferrer">
                      megnyitás
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        Katalógus ellenőrizve: festékek {CATALOG_CHECKED.paints}, padlók {CATALOG_CHECKED.floors}, ajtók {CATALOG_CHECKED.doors}, függönyök {CATALOG_CHECKED.curtains}, lámpák {LAMPS_CHECKED}, bútorok{' '}
        {CATALOG_CHECKED.furniture}. Az árak és az elérhetőség változhat; a képernyőszín közelítés, végső döntés előtt fizikai minta kell.
      </p>
    </>
  );
}

function TakeoffTab({ v }: { v: Variant }) {
  const sheets = useMemo(() => takeoff(v), [v]);
  return (
    <>
      <ReportHead
        title={`Anyagkiírás – ${v.name}`}
        sub="Mennyiségek szakmánként a modell méreteiből, ajánlatkéréshez. Becslés: a végleges mennyiséget a szakember helyszíni felmérése adja."
        csv={() => saveSheets(`anyagkiiras ${v.name.split(' – ')[0]}`, sheets)}
      />
      {sheets.map((s) => (
        <SheetTable key={s.title} sheet={s} />
      ))}
    </>
  );
}

function DoorsTab({ v }: { v: Variant }) {
  const choices = useStore((s) => s.choices);
  const sheet = useMemo(() => doorSchedule(v, choices), [v, choices]);
  return (
    <>
      <ReportHead title={`Ajtók – ${v.name}`} sub="Ajtós ajánlatkéréshez: nyílásonként a méret, a nyitásirány és a teendő." csv={() => saveSheets(`ajtok ${v.name.split(' – ')[0]}`, [sheet])} />
      <SheetTable sheet={sheet} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Költségkeret

function CostBar({ c, max }: { c: VariantCost; max: number }) {
  const lo = c.total + BUDGET.electric[0] + BUDGET.trades[0];
  const hi = c.total + BUDGET.electric[1] + BUDGET.trades[1];
  const pct = (x: number) => `${(100 * x) / max}%`;
  return (
    <div className="cost-bar" title={`Anyag ${fmtM(c.total)} + munka ${fmtM(BUDGET.electric[0] + BUDGET.trades[0])}–${fmtM(BUDGET.electric[1] + BUDGET.trades[1])} = ${fmtM(lo)}–${fmtM(hi)}`}>
      <i className="labour" style={{ width: pct(BUDGET.electric[0] + BUDGET.trades[0]) }} />
      <i className="range" style={{ width: pct(BUDGET.electric[1] + BUDGET.trades[1] - BUDGET.electric[0] - BUDGET.trades[0]) }} />
      <i className="material" style={{ width: pct(c.total) }} />
      <b className="cap" style={{ left: pct(BUDGET.cap) }} />
    </div>
  );
}

function BudgetTab({ v }: { v: Variant }) {
  const s = useStore();
  const plan = useActivePlan();
  const [scope, setScope] = useState<'short' | 'all'>(s.shortlist.length ? 'short' : 'all');
  const current = useMemo(
    () => costOf(shoppingList(v, plan, s.choices, s.layers.furniture ? s.furniturePicks : null, s.layers.decor ? s.decor : []), v),
    [v, plan, s.choices, s.layers.furniture, s.furniturePicks, s.layers.decor, s.decor],
  );
  const list = scope === 'short' ? s.variants.filter((x) => s.shortlist.includes(x.id)) : s.variants;
  const costs = useMemo(() => list.map((x) => (x.id === v.id ? current : variantCost(x, s.lightPlans, s.choices))), [list, current, v.id, s.lightPlans, s.choices]);
  const max = Math.max(BUDGET.cap * 1.08, ...costs.map((c) => c.total + BUDGET.electric[1] + BUDGET.trades[1]));
  const sheet: Sheet = {
    title: 'Változatok becsült költsége',
    cols: ['Változat', ...COST_GROUPS.map((g) => `${g} (Ft)`), 'Anyag összesen (Ft)', 'Munkával (M Ft)', 'A 10 M Ft-hoz'],
    rows: costs.map((c) => {
      const lo = c.total + BUDGET.electric[0] + BUDGET.trades[0];
      const hi = c.total + BUDGET.electric[1] + BUDGET.trades[1];
      return [c.v.name, ...COST_GROUPS.map((g) => Math.round(c.groups[g])), Math.round(c.total), `${fmtM(lo)} – ${fmtM(hi)}`, hi <= BUDGET.cap ? 'belefér' : lo <= BUDGET.cap ? 'határon' : 'túllépi'];
    }),
  };
  return (
    <>
      <ReportHead
        title="Költségkeret"
        sub={`Keret: ${fmtM(BUDGET.cap)}, mindenestül. Munkabecslés: villamos ${fmtM(BUDGET.electric[0])}–${fmtM(BUDGET.electric[1])}; burkolás, festés, bontás, szállítás ${fmtM(BUDGET.trades[0])}–${fmtM(BUDGET.trades[1])}; konszignáció és termékek kb. ${fmtM(BUDGET.products)}. Forrás: ${BUDGET.source}.`}
        csv={() => saveSheets('koltsegkeret', [sheet])}
      >
        <Segmented
          value={scope}
          options={[
            { v: 'short', label: `szűkített lista (${s.shortlist.length})` },
            { v: 'all', label: `mind (${s.variants.length})` },
          ]}
          onChange={setScope}
        />
      </ReportHead>
      <section className="sheet">
        <h3>Az aktív változat: {v.name}</h3>
        <div className="cost-cards">
          {COST_GROUPS.map((g) => (
            <div key={g}>
              <small>{g}</small>
              <b>{fmtFt(current.groups[g])}</b>
            </div>
          ))}
          <div>
            <small>Anyag összesen</small>
            <b>{fmtM(current.total)}</b>
            <small>a „termékek” keretsor ({fmtM(BUDGET.products)}) {current.total <= BUDGET.products ? 'alatt' : 'fölött'}</small>
          </div>
          <div>
            <small>Munkával együtt</small>
            <b>
              {fmtM(current.total + BUDGET.electric[0] + BUDGET.trades[0])} – {fmtM(current.total + BUDGET.electric[1] + BUDGET.trades[1])}
            </b>
            <small>keret: {fmtM(BUDGET.cap)}</small>
          </div>
        </div>
        {current.missing > 0 && <p className="note">{current.missing} tételnek nincs kiolvasható ára – a becslés ennyivel alacsonyabb.</p>}
      </section>
      <section className="sheet">
        <h3>Változatok ({costs.length})</h3>
        <p className="note no-print">
          A sáv: <i className="legend-labour" /> munka (alsó becslés) <i className="legend-range" /> munka (felső becslés) <i className="legend-material" /> anyag (a változat termékei, saját
          világítással és a hozzá illő bútorokkal) – a függőleges vonal a 10 M Ft-os keret.
        </p>
        <table className="cost-table">
          <tbody>
            {costs.map((c) => (
              <tr key={c.v.id} className={c.v.id === v.id ? 'on' : ''}>
                <td>{c.v.name}</td>
                <td className="num">{fmtM(c.total)}</td>
                <td className="bar-cell">
                  <CostBar c={c} max={max} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note">
          Nincs benne: villamos anyag (a munkabecslésben), konyha és fürdő, szerelvények, segédanyagok, szállítás, a nem katalógusos bútorok. Az árak a katalógus ellenőrzésének idejéből
          valók.
        </p>
      </section>
    </>
  );
}

function SamplesTab({ v }: { v: Variant }) {
  const s = useStore();
  const [scope, setScope] = useState<'short' | 'active'>(s.shortlist.length ? 'short' : 'active');
  const vs = scope === 'short' ? s.variants.filter((x) => s.shortlist.includes(x.id)) : [v];
  const sheet = useMemo(() => sampleList(vs), [vs]);
  return (
    <>
      <ReportHead title="Mintalista" sub="Döntés előtt: a szűkített lista termékeinek fizikai mintái, bolttal és linkkel." csv={() => saveSheets('mintalista', [sheet])}>
        <Segmented
          value={scope}
          options={[
            { v: 'short', label: `szűkített lista (${s.shortlist.length})` },
            { v: 'active', label: 'aktív változat' },
          ]}
          onChange={setScope}
        />
      </ReportHead>
      {scope === 'short' && !s.shortlist.length ? <p className="note">A szűkített lista üres – az Összevetés lapon állítható össze.</p> : <SheetTable sheet={sheet} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Villanyszerelői pontlista

function RoomPlan({ room, rows }: { room: Room; rows: ReturnType<typeof elecRows> }) {
  const X = room.size.x.v;
  const Z = room.size.z.v;
  const pad = 420;
  const k = 1;
  const wallLabel = (w: 'z0' | 'z1' | 'x0' | 'x1') => room.walls[w].name;
  return (
    <svg className="elec-plan" viewBox={`${-pad} ${-pad} ${X + 2 * pad} ${Z + 2 * pad}`} preserveAspectRatio="xMidYMid meet">
      <rect x={0} y={0} width={X} height={Z} fill="none" stroke="currentColor" strokeWidth={30 * k} />
      {room.openings.map((o) => {
        const a = o.offset.v;
        const b = a + o.width.v;
        const seg = o.wall === 'z0' ? [a, 0, b, 0] : o.wall === 'z1' ? [a, Z, b, Z] : o.wall === 'x0' ? [0, a, 0, b] : [X, a, X, b];
        return <line key={o.id} x1={seg[0]} y1={seg[1]} x2={seg[2]} y2={seg[3]} stroke={o.kind === 'window' ? '#6aa6d8' : 'var(--panel, #fff)'} strokeWidth={o.kind === 'window' ? 60 : 50} />;
      })}
      <text x={X / 2} y={-140} textAnchor="middle" className="wall-label">
        {wallLabel('z0')}
      </text>
      <text x={X / 2} y={Z + 240} textAnchor="middle" className="wall-label">
        {wallLabel('z1')}
      </text>
      <text x={-140} y={Z / 2} textAnchor="middle" className="wall-label" transform={`rotate(-90 ${-140} ${Z / 2})`}>
        {wallLabel('x0')}
      </text>
      <text x={X + 140} y={Z / 2} textAnchor="middle" className="wall-label" transform={`rotate(90 ${X + 140} ${Z / 2})`}>
        {wallLabel('x1')}
      </text>
      <circle cx={0} cy={0} r={70} fill="currentColor" />
      {rows.map((r) => (
        <g key={r.id}>
          <circle cx={r.x} cy={r.z} r={r.from === 'terv' ? 85 : 70} fill={r.color} stroke={r.from === 'terv' ? 'currentColor' : 'none'} strokeWidth={20} strokeDasharray={r.from === 'terv' ? '30 20' : undefined} />
          <text x={r.x + 110} y={r.from === 'terv' ? r.z - 110 : r.z + 60} className={`pt-label ${r.from}`}>
            {r.id.split('/').pop()}
          </text>
        </g>
      ))}
    </svg>
  );
}

function ElectricalTab() {
  const s = useStore();
  const [planId, setPlanId] = useState(s.activePlanId);
  const plan = s.lightPlans.find((p) => p.id === planId);
  const [roomSel, setRoomSel] = useState<'all' | string>('all');
  const rooms = roomSel === 'all' ? ROOMS : ROOMS.filter((r) => r.id === roomSel);
  const data = rooms.map((r) => ({ room: r, rows: elecRows(r, plan) }));
  const sheets: Sheet[] = data.map(({ room, rows }) => ({
    title: room.name,
    cols: ['Jel', 'Mi', 'Állapot', 'Fal / hely', 'Hely (mm)', 'Magasság (mm)', 'Megjegyzés'],
    rows: rows.map((r) => [r.id, r.what, r.state, r.where, r.pos, r.height, r.note]),
  }));
  return (
    <>
      <ReportHead
        title="Villanyszerelői pontlista"
        sub={`A napló villamos pontjai (meglévő, tervezett, lezárt) és a(z) „${plan?.name ?? '–'}” világítási terv lámpáinak kiállásai. A fal menti távolság a megnevezett sarokponttól, a pont közepéig (a jelölt eseteknél az alsó élig); zárójelben az adat státusza, ha nem mért.`}
        csv={() => saveSheets('villanyszereloi-pontlista', sheets)}
      >
        <select value={roomSel} onChange={(e) => setRoomSel(e.target.value)}>
          <option value="all">minden helyiség</option>
          {ROOMS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select value={planId} onChange={(e) => setPlanId(e.target.value)} title="Melyik világítási terv lámpái kerüljenek a listára">
          {s.lightPlans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </ReportHead>
      <p className="note">
        Jelmagyarázat:{' '}
        {ELEC_LEGEND.map(([l, c]) => (
          <span key={l} className="legend-item">
            <i style={{ background: c }} /> {l}
          </span>
        ))}{' '}
        · szaggatott körvonal: a világítási terv javaslata · fekete pont: a mérés kezdősarka. A teljes alu → réz felújításnál a meglévő pontok helyreferenciák; a végleges pontokat a
        villanyszerelővel a bejáráson kell egyeztetni.
      </p>
      {data.map(({ room, rows }, i) => (
        <section key={room.id} className="sheet elec-room">
          <h3>
            {room.name} – {Math.round(room.size.x.v)} × {Math.round(room.size.z.v)} mm, belmagasság {Math.round(room.size.h.v)} mm
          </h3>
          <div className="elec-grid">
            <RoomPlan room={room} rows={rows} />
            <div>
              <p className="note">
                Mérés: a(z) {cornerOf(room, 'z0').toLowerCase()} és a(z) {room.walls.z0.name.toLowerCase()} sarkától (fekete pont). A falakon: {(['z0', 'x1', 'z1', 'x0'] as const).map((w) => `${room.walls[w].name.toLowerCase()} – a(z) ${cornerOf(room, w).toLowerCase()} felőli saroktól`).join('; ')}.
              </p>
              <SheetTable sheet={{ ...sheets[i], title: `Pontok (${rows.length})` }} />
            </div>
          </div>
        </section>
      ))}
    </>
  );
}

function ChecksTab({ v }: { v: Variant }) {
  const s = useStore();
  const room = getRoom(s.roomId);
  const findings = useMemo(() => runChecks(room, v, s.choices, s.layers.furniture ? s.furniturePicks : null, s.layers.decor ? s.decor : []), [room, v, s.choices, s.layers, s.furniturePicks, s.decor]);
  return (
    <>
      <ReportHead title={`Ellenőrzések – ${room.name}`} sub={`${v.name}. A helyiség a fő nézet helyiségválasztójával váltható.`} />
      <ul className="findings">
        {findings.map((f, i) => (
          <li key={i} className={f.level}>
            {f.text}
          </li>
        ))}
      </ul>
    </>
  );
}

function DataTab() {
  const s = useStore();
  const room = getRoom(s.roomId);
  const rows = useMemo(() => collectVals(room), [room]);
  return (
    <>
      <ReportHead title={`Adatok és források – ${room.name}`} sub={room.source} />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Elem</th>
              <th>Adat</th>
              <th className="num">Érték (mm)</th>
              <th>Státusz</th>
              <th>Forrás</th>
              <th>Megjegyzés</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.group}</td>
                <td>{r.label}</td>
                <td className="num">{r.v === null ? '–' : r.v}</td>
                <td>
                  <span className="status" style={{ background: STATUS_INFO[r.s].color }}>
                    {r.s}
                  </span>{' '}
                  {STATUS_INFO[r.s].label}
                </td>
                <td>{r.refs}</td>
                <td>{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function ReportBody({ tab }: { tab: OverlayId }) {
  const activeId = useStore((s) => s.activeId);
  const v = useVariant(activeId);
  switch (tab) {
    case 'products':
      return <ProductsTab v={v} />;
    case 'takeoff':
      return <TakeoffTab v={v} />;
    case 'doors':
      return <DoorsTab v={v} />;
    case 'budget':
      return <BudgetTab v={v} />;
    case 'samples':
      return <SamplesTab v={v} />;
    case 'electrical':
      return <ElectricalTab />;
    case 'checks':
      return <ChecksTab v={v} />;
    case 'data':
      return <DataTab />;
    default:
      return null;
  }
}
