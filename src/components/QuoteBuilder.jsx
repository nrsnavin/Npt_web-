import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buyerCards as buyerCardsApi, components as componentsApi, enquiries as enquiriesApi, materials as materialsApi,
  moulds as mouldsApi, quotations as quotationsApi, tradedItems as tradedItemsApi,
} from '../api/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Notice } from './ui.jsx';
import { CustomerSelect, EnquirySelect, MasterModelSelect, MaterialSelect } from './pickers.jsx';
import { inDays } from '../utils/pipeline.js';
import { formatDate } from '../utils/format.js';
import { rupees } from '../utils/pricing.js';
import {
  AS_MOULD, DELIVERY_TERMS, MANUFACTURE, MARKUPS, MAX_ITEMS, NONE, PAYMENT_TERMS, TRADE, blankItem, costOf, costPayload,
  isBlank, isNamed, itemFromLine, itemsFromEnquiry, lineFor, masterMatch, modelPicked, nudge, pick, problemWith, returnsOf, samePrice,
  suggestedPrice, tick, tiersOf, withMaster,
} from '../utils/quoteBuilder.js';
import { GRAM_STEP } from '../utils/grams.js';
import { sayList } from '../utils/productDetails.js';

const FREIGHT = [
  { value: 'ex_factory', label: 'Ex-factory' },
  { value: 'fob', label: 'FOB' },
  { value: 'cif', label: 'CIF' },
  { value: 'door_delivery', label: 'Door delivery' },
];

/** The trading master, for a trade hanger's picker. */

/** One figure of the cost build-up. */
function Tile({ label, value, strong = false, tone }) {
  return (
    <div className={`min-w-0 rounded-lg border px-2.5 py-1.5 ${strong ? 'border-accent/40 bg-accent/[0.06]' : 'border-line/[0.1] bg-line/[0.02]'}`}>
      <p className="truncate text-xs text-steel-400">{label}</p>
      <p className={`truncate text-sm tabular-nums ${tone || (strong ? 'text-steel-50' : 'text-steel-100')} ${strong ? 'font-bold' : 'font-semibold'}`}>{value}</p>
    </div>
  );
}

/**
 * Register records by id, fetched once a session and shared by every item: ten items on one
 * mould ask for it once.
 */
function useRegister(fetchOne) {
  const cache = useRef(new Map());
  const [, redraw] = useState(0);
  const get = (id) => {
    if (!id || id === NONE) return undefined;
    if (!cache.current.has(id)) {
      cache.current.set(id, null);
      fetchOne(id)
        .then((row) => { cache.current.set(id, row); redraw((n) => n + 1); })
        .catch(() => {});
    }
    return cache.current.get(id) || undefined;
  };
  return get;
}

/** A whole part register for a plain select — "As the mould" and "Not required" need to be options. */
function usePartList(kind) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let live = true;
    componentsApi.list({ kind, isActive: 'true', limit: 200 })
      .then((found) => live && setRows(Array.isArray(found) ? found : found?.data || []))
      .catch(() => {});
    return () => { live = false; };
  }, [kind]);
  return rows;
}

/** What was quoted before for this mould in this resin — same hook and clips first. */
function PreviousPrice({ mould, material, hook, clip }) {
  const [found, setFound] = useState(null);
  const ref = (value) => (value && value !== NONE ? value : undefined);
  useEffect(() => {
    if (!mould || !material) { setFound(null); return undefined; }
    let live = true;
    setFound(undefined);
    quotationsApi.previous({ mould, material, hook: ref(hook), clip: ref(clip) })
      .then((data) => live && setFound(data))
      .catch(() => live && setFound({ same: [], similar: [] }));
    return () => { live = false; };
  }, [mould, material, hook, clip]);

  const last = found?.same?.[0];
  const near = found?.similar?.[0];
  return (
    <div className="min-w-0 rounded-lg border border-accent/30 bg-accent/[0.05] px-3 py-1.5 text-xs" aria-live="polite">
      {!mould || !material ? (
        <p className="text-steel-400">Pick model and material to see earlier quotes</p>
      ) : found === undefined ? (
        <p className="text-steel-400">Looking up earlier quotes…</p>
      ) : last ? (
        <p className="text-steel-200">
          <span className="font-semibold text-steel-50">Last quoted {rupees(last.price)}</span>
          {` · ${last.number}${last.customer ? ` · ${last.customer}` : ''} · ${formatDate(last.at)}`}
        </p>
      ) : (
        <p className="text-steel-200">
          <span className="font-semibold text-steel-50">No previous exact-match quotation</span>
          {near ? ` · other parts: ${rupees(near.price)} (${near.number})` : ''}
        </p>
      )}
    </div>
  );
}

/** A register rate in an option, for those who may see costs [§8]; nothing for anybody else. */
const rateOf = (seesCost, value) => (seesCost && value != null ? ` — ${rupees(value)}` : '');

/**
 * A cost tile a person may type over, for the trade panel under a row. Blank shows the register's
 * figure in grey and uses it; a typed figure wins and is saved.
 */
function EditTile({ label, value, placeholder, onChange, step = '0.01', strong = false }) {
  return (
    <label className={`block min-w-0 rounded-lg border px-2 py-1 ${strong ? 'border-accent/40 bg-accent/[0.06]' : 'border-line/[0.1] bg-line/[0.02]'}`}>
      <span className="block truncate text-xs text-steel-400">{label}</span>
      <input
        type="number"
        min="0"
        step={step}
        className="w-full bg-transparent py-0.5 text-sm font-semibold tabular-nums text-steel-100 outline-none placeholder:font-normal placeholder:text-steel-400"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
      />
    </label>
  );
}

/**
 * A part cell — hook or clips — as one dropdown, the way the plant's sheet picks them: "Not in
 * price" leaves it out of the cost whatever the mould says; any other choice puts it in.
 */
const OFF = '__off';
function PartCell({ label, on, value, onPick, rows, fromMould, seesCost, disabled }) {
  return (
    <select className="xl-cell" value={on ? value : OFF} disabled={disabled} onChange={(event) => onPick(event.target.value)} aria-label={label}>
      <option value={OFF}>Not in price</option>
      <option value={AS_MOULD}>{`As the mould${seesCost && fromMould != null ? ` (${rupees(fromMould)})` : ''}`}</option>
      {rows.map((row) => (
        <option key={row._id} value={row._id}>{`${row.name}${row.colour ? ` · ${row.colour}` : ''}${rateOf(seesCost, row.ratePerPiece)}`}</option>
      ))}
    </select>
  );
}

/**
 * A cost cell a person may type over. Blank shows the register's figure in grey and uses it; a
 * typed figure wins and is saved. A part not in the price shows a dash and takes nothing.
 */
function CostCell({ label, value, placeholder, onChange, off, step = '0.01' }) {
  if (off) return <div className="xl-calc text-steel-500" title={`${label}: not in price`}>—</div>;
  return (
    <input
      type="number"
      min="0"
      step={step}
      className="xl-cell xl-num"
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
    />
  );
}

/** A cost cell with its own tick — packing and misc are in the price only when ticked. */
function TickCostCell({ label, checked, onTick, ...cell }) {
  return (
    <div className="flex items-center">
      <input type="checkbox" className="ml-1.5 h-3.5 w-3.5 shrink-0" checked={checked} onChange={(event) => onTick(event.target.checked)} aria-label={`${label} in the price`} title={checked ? `${label} is in the price — untick to leave it out` : `Tick to put ${label.toLowerCase()} in the price`} />
      <div className="min-w-0 flex-1"><CostCell label={label} off={!checked} {...cell} /></div>
    </div>
  );
}

/** The sheet's columns — letters as Excel shows them, the label as the plant's Entry sheet names it. */
const COST_COLUMNS = [
  { key: 'gram', label: 'Gram', width: 'w-[4.5rem]' },
  { key: 'rate', label: '₹ / kg', width: 'w-[4.5rem]' },
  { key: 'sub', label: 'Sub total', width: 'w-[4.75rem]' },
  { key: 'job', label: 'Job work', width: 'w-[4.5rem]' },
  { key: 'hookCost', label: 'Hook ₹', width: 'w-[4.5rem]' },
  { key: 'clipCost', label: 'Clips ₹', width: 'w-[4.5rem]' },
  { key: 'printCost', label: 'Print ₹', width: 'w-[4.5rem]' },
  { key: 'packing', label: 'Packing ₹', width: 'w-[5.5rem]' },
  { key: 'misc', label: 'Misc ₹', width: 'w-[5.5rem]' },
  { key: 'inward', label: 'Inward ₹', width: 'w-[4.75rem]' },
  { key: 'net', label: 'Net Total', width: 'w-[5rem]' },
  { key: 't10', label: '10%', width: 'w-[4.5rem]' },
  { key: 't15', label: '15%', width: 'w-[4.5rem]' },
  { key: 't20', label: '20%', width: 'w-[4.5rem]' },
];
export function sheetColumns(seesCost) {
  return [
    { key: 'row', label: '#', width: 'w-10' },
    { key: 'model', label: 'Hanger model', width: 'w-52', sticky: true },
    { key: 'type', label: 'Trade / Manufacture', width: 'w-36' },
    { key: 'material', label: 'Material', width: 'w-44' },
    { key: 'colour', label: 'Colour', width: 'w-24' },
    { key: 'print', label: 'Printing', width: 'w-36' },
    { key: 'hook', label: 'Hook', width: 'w-40' },
    { key: 'clips', label: 'Clips', width: 'w-40' },
    ...(seesCost ? COST_COLUMNS : []),
    { key: 'price', label: 'Quoted rate ₹', width: 'w-[6.5rem]' },
    { key: 'moq', label: 'Min. pcs', width: 'w-24' },
    { key: 'buyerModel', label: "Buyer's model no.", width: 'w-36' },
    { key: 'actions', label: '', width: 'w-16' },
  ];
}

/** "A", "B", … "AA" — the column letters along the top of the sheet. */
export const columnLetter = (index) => {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

/**
 * One model on the quotation as a row of the sheet: what it is, what it costs, and the rate it
 * goes out at — and under it, when opened, what the row has no column for: earlier quotes, the
 * floor, the paise nudges, the supplier's side of a trade piece and the product details.
 */
function ItemRow({ index, item, onChange, onResolve, onRemove, removable, markup, seesCost, registers, parts, editing, sent, onDetailed, columns, layout = 'row' }) {
  const trade = item.procurement === TRADE;
  const tool = trade ? undefined : registers.mould(item.mould);
  const traded = trade ? registers.traded(item.tradedItem) : undefined;
  const resin = registers.material(item.materialRef);
  const hook = registers.part(item.hookRef);
  const clip = registers.part(item.clipRef);
  const print = registers.part(item.printRef);
  const cost = costOf(item, { tool, resin, hook, clip, print, traded });
  const suggested = suggestedPrice(cost.exactBase, markup);
  const [open, setOpen] = useState(false);
  /* On a phone's card: the cost figures fold away under their Net Total. */
  const [costOpen, setCostOpen] = useState(false);
  /* A bought-in piece whose master carries clips and packing has them: ticked once, when the item
     is picked, so its making cost shows whole — and untickable after, as any other line. */
  const tickedFor = useRef(null);
  useEffect(() => {
    if (!trade || !traded?._id || tickedFor.current === traded._id) return;
    tickedFor.current = traded._id;
    let next = item;
    if (Number(traded.buildUp?.clipsCost) > 0 && !item.withClip) next = tick(next, 'withClip', true);
    if (Number(traded.buildUp?.packingCost) > 0 && !item.withPacking) next = tick(next, 'withPacking', true);
    if (next !== item) onChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade, traded?._id]);
  const set = (key) => (value) => onChange({ ...item, [key]: value });
  const setFrom = (key) => (event) => set(key)(event.target.value);
  const choose = (key) => (value) => onChange(pick(item, key, value || ''));
  const toggle = (flag) => (on) => onChange(tick(item, flag, on));
  /* Hook and clips: one dropdown — "Not in price", or the part, which puts it in. */
  const partPick = (flag, key) => (value) => onChange(value === OFF ? tick(item, flag, false) : tick(pick(item, key, value), flag, true));
  const figure = (key) => (value) => onChange({ ...item, figures: { ...item.figures, [key]: value } });
  const reg = (key, digits = 2) => (cost.register[key] ? Number(cost.register[key]).toFixed(digits) : '0.00');
  const n = index + 1;
  const priceLocked = editing && sent;
  const returns = returnsOf(item.unitPrice === '' ? suggested : item.unitPrice, cost.exactBase);
  const tiers = tiersOf(cost.exactBase);
  const missing = editing && item.missingAtOpen.length > 0;

  const cells = {
    row: (
      <button
        type="button"
        className="flex h-9 w-full items-center justify-center gap-0.5 bg-line/[0.06] text-xs font-semibold text-steel-400 hover:text-steel-100"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`${open ? 'Hide' : 'Show'} more on item ${n}`}
        title="Earlier quotes, floor, nudges and details"
      >
        {n}<span aria-hidden className="text-xs">{open ? '▾' : '▸'}</span>
      </button>
    ),
    /* Every model on one list — the moulds made here and the trading master's bought-in pieces —
       so the person types the code the buyer said and the type follows the pick. */
    model: (
      <MasterModelSelect
        value={trade ? (item.tradedItem ? `t${item.tradedItem}` : '') : (item.mould ? `m${item.mould}` : '')}
        onChange={(ref) => onChange(modelPicked(item, ref))}
        disabled={priceLocked}
        emptyLabel="Search model (e.g. AC-25)"
        inputClassName="xl-cell"
        aria-label={`Model on item ${n}`}
      />
    ),
    type: (
      <select
        className="xl-cell"
        value={item.procurement}
        disabled={priceLocked}
        onChange={(event) => onChange(pick(pick({ ...item, procurement: event.target.value }, 'mould', ''), 'tradedItem', ''))}
        aria-label={`Made here or trade on item ${n}`}
      >
        <option value={MANUFACTURE}>Manufacture</option>
        <option value={TRADE}>Trade</option>
      </select>
    ),
    material: <MaterialSelect value={item.materialRef} onChange={choose('materialRef')} emptyLabel="Material" inputClassName="xl-cell" aria-label={`Material on item ${n}`} />,
    colour: <input className="xl-cell" value={item.colour} onChange={setFrom('colour')} placeholder="White" aria-label={`Colour on item ${n}`} />,
    print: (
      <select className="xl-cell" value={item.printRef} onChange={(event) => choose('printRef')(event.target.value)} aria-label={`Printing on item ${n}`}>
        <option value={NONE}>No printing</option>
        <option value={AS_MOULD}>{`As the mould${seesCost && tool ? ` (${rupees(tool.printingCost || 0)})` : ''}`}</option>
        {parts.print.map((row) => (
          <option key={row._id} value={row._id}>{`${row.name}${rateOf(seesCost, row.ratePerPiece)}`}</option>
        ))}
      </select>
    ),
    hook: <PartCell label={`Hook on item ${n}`} on={item.withHook} value={item.hookRef} onPick={partPick('withHook', 'hookRef')} rows={parts.hook} fromMould={tool ? tool.hookCost || 0 : null} seesCost={seesCost} />,
    clips: <PartCell label={`Clips on item ${n}`} on={item.withClip} value={item.clipRef} onPick={partPick('withClip', 'clipRef')} rows={parts.clip} fromMould={tool ? tool.clipsCost || 0 : null} seesCost={seesCost} />,
    /* The making cost — resin, job work, hook, clips, packing — for a made piece and a bought-in one
       alike: the trading master's build-up fills the cells [utils/quoteBuilder.js `costOf`]. */
    gram: <CostCell label={`Grammage (g) on item ${n}`} value={item.figures.gramWeight} placeholder={cost.register.gramWeight ? String(cost.register.gramWeight) : '0'} onChange={figure('gramWeight')} step={GRAM_STEP} />,
    rate: <CostCell label={`${cost.resin ? `${cost.resin}/kg` : 'Material/kg'} on item ${n}`} value={item.figures.rawMaterialRate} placeholder={reg('rawMaterialRate')} onChange={figure('rawMaterialRate')} />,
    sub: <div className="xl-calc" title="Gram × ₹/kg ÷ 1000">{cost.materialCost ? cost.materialCost.toFixed(2) : ''}</div>,
    job: <CostCell label={`Job cost on item ${n}`} value={item.figures.jobWorkCost} placeholder={reg('jobWorkCost')} onChange={figure('jobWorkCost')} />,
    /* The hook's price is written in, not greyed: the register's where it has one, nothing where it has none, changeable either way. */
    hookCost: <CostCell label={`Hook cost on item ${n}`} value={item.figures.hookCost === '' ? reg('hookCost') : item.figures.hookCost} placeholder="0.00" onChange={figure('hookCost')} off={!item.withHook} />,
    clipCost: <CostCell label={`Clip cost on item ${n}`} value={item.figures.metalClipsCost} placeholder={reg('metalClipsCost')} onChange={figure('metalClipsCost')} off={!item.withClip} />,
    printCost: <CostCell label={`Printing cost on item ${n}`} value={item.figures.printingCost} placeholder={reg('printingCost')} onChange={figure('printingCost')} off={item.printRef === NONE} />,
    packing: <TickCostCell label="Packing" checked={item.withPacking} onTick={toggle('withPacking')} value={item.figures.packingCost} placeholder={reg('packingCost')} onChange={figure('packingCost')} />,
    misc: <TickCostCell label="Misc" checked={item.withMisc} onTick={toggle('withMisc')} value={item.figures.otherCost} placeholder="0.00" onChange={figure('otherCost')} />,
    /* What the supplier charges, for a bought-in piece: when given, it is the cost the price is built on. */
    inward: trade
      ? <CostCell label={`Inward price on item ${n}`} value={item.figures.inwardPrice} placeholder={reg('inwardPrice')} onChange={figure('inwardPrice')} />
      : <div className="xl-calc text-steel-500" title="Made here — no inward price">—</div>,
    net: <div className="xl-calc font-bold text-steel-50" title={cost.supplied ? 'Inward price + print + misc' : 'Sub total + job work + hook + clips + print + packing + misc'}>{cost.base ? cost.base.toFixed(2) : ''}</div>,
    ...Object.fromEntries(tiers.map(([percent, price]) => [`t${percent}`, (
      <button
        type="button"
        disabled={!price || priceLocked}
        onClick={() => set('unitPrice')(price.toFixed(2))}
        className={`xl-calc w-full ${samePrice(item.unitPrice, price) ? 'bg-flame-500/15 font-bold text-steel-50' : 'hover:bg-flame-500/10'} disabled:hover:bg-line/[0.05]`}
        title={percent === 10 ? 'The floor — click to quote at it' : `Cost plus ${percent}% — click to quote at it`}
      >
        {price ? price.toFixed(2) : ''}
      </button>
    )])),
    price: (
      <input
        type="number"
        min="0"
        step="0.05"
        className="xl-cell xl-num bg-warn-500/[0.08] font-bold"
        value={item.unitPrice}
        onChange={setFrom('unitPrice')}
        disabled={priceLocked}
        placeholder={seesCost && suggested ? suggested.toFixed(2) : '—'}
        aria-label={`Final rate on item ${n}`}
        title={priceLocked ? 'Rate with the buyer — change it by a revision' : 'Final quoted rate / piece (₹)'}
      />
    ),
    moq: <input type="number" min="0" className="xl-cell xl-num" value={item.moq} onChange={setFrom('moq')} placeholder={(trade ? traded?.moq : tool?.moq) ? String(trade ? traded.moq : tool.moq) : ''} aria-label={`Minimum on item ${n}`} />,
    buyerModel: <input className="xl-cell" value={item.modelNumber} onChange={setFrom('modelNumber')} onBlur={onResolve} disabled={priceLocked} placeholder={(trade ? traded?.modelNumber : tool?.mouldCode) || 'NPT-400S'} aria-label={`Model number on item ${n}`} />,
    actions: (
      <div className="flex h-9 items-center justify-center">
        <button
          type="button"
          className="grid h-7 w-7 place-items-center rounded text-steel-400 hover:bg-line/[0.08] hover:text-danger-400 disabled:opacity-30"
          onClick={onRemove}
          disabled={!removable}
          aria-label={`Remove item ${n}`}
          title={removable ? 'Remove this item' : sent ? 'A model comes off a sent quotation through a revision' : 'A quotation needs at least one item'}
        >
          ×
        </button>
      </div>
    ),
  };

  /* The product details the enquiry did not give — filled in where known; never a gate on the quote. */
  const missingNote = missing && (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
      <span className="font-semibold text-steel-100">Not given on the enquiry: {sayList(item.missingAtOpen)}</span>
      <input className="input h-8 min-h-0 w-56 py-1 text-xs" value={item.detailPacking} onChange={setFrom('detailPacking')} placeholder="Packing — 200 pcs per carton" aria-label={`Packing details on item ${n}`} />
    </div>
  );
  /* What the row has no column for: earlier quotes, nudges, the floor, the supplier's side. */
  const more = (
    <>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="min-w-0 max-w-md flex-1">
                    {trade
                      ? <p className="rounded-lg border border-line/[0.1] px-3 py-1.5 text-steel-400">Trade hanger — costed at the supplier’s inward price, no material added.</p>
                      : <PreviousPrice mould={item.mould} material={item.materialRef} hook={item.withHook ? item.hookRef : NONE} clip={item.withClip ? item.clipRef : NONE} />}
                  </div>
                  {!priceLocked && [-10, -5, 5, 10].map((step) => (
                    <button
                      key={step}
                      type="button"
                      className="h-8 shrink-0 rounded-md border border-line/[0.15] px-1.5 font-semibold text-steel-200 hover:border-accent/50 hover:text-steel-50"
                      onClick={() => set('unitPrice')(nudge(item.unitPrice === '' ? suggested || 0 : item.unitPrice, step))}
                      aria-label={`${step > 0 ? 'Add' : 'Take off'} ${Math.abs(step)} paise on item ${n}`}
                    >
                      {step > 0 ? `+${step}p` : `${step}p`}
                    </button>
                  ))}
                  {seesCost && suggested != null && !priceLocked && (
                    <button type="button" className="btn-secondary h-8 min-h-0 shrink-0 whitespace-nowrap px-3 text-xs" onClick={() => set('unitPrice')(suggested.toFixed(2))} disabled={samePrice(item.unitPrice, suggested)}>
                      Use {rupees(suggested)} (Net + {markup}%)
                    </button>
                  )}
                  {seesCost && returns && (
                    <span className="text-steel-300">
                      Markup <b className="text-steel-100">{returns.markup}%</b> · Margin <b className="text-steel-100">{returns.margin}%</b> ({rupees(returns.perPiece)}/pc)
                    </span>
                  )}
                  {seesCost && editing && (
                    <label className="flex items-center gap-1.5 text-steel-300">
                      Floor
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input h-8 min-h-0 w-24 py-1 text-xs tabular-nums"
                        value={item.minimumOverride}
                        onChange={setFrom('minimumOverride')}
                        placeholder={tiers[0][1] ? tiers[0][1].toFixed(2) : ''}
                        aria-label={`Floor override on item ${n}`}
                        title="Blank means the standing floor, the 10% tier. Below the floor goes to Admin."
                      />
                    </label>
                  )}
                  {seesCost && editing && item.lineId && onDetailed && (
                    <button type="button" className="ml-auto font-semibold text-accent hover:underline" onClick={() => onDetailed(item.lineId)}>
                      Detailed view ↗
                    </button>
                  )}
                </div>
              {seesCost && trade && (
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-aqua-500/25 bg-aqua-500/[0.05] p-1.5 pl-2 sm:grid-cols-3 xl:grid-cols-6" data-trade-price>
                  {/* The supplier's side: what they charge, what that leaves them, and the price built on it. */}
                  <EditTile label="Inward price" value={item.figures.inwardPrice} placeholder={reg('inwardPrice')} onChange={figure('inwardPrice')} strong />
                  <Tile
                    label="Supplier keeps"
                    value={cost.supplierKeeps == null ? '—' : `${rupees(cost.supplierKeeps)} · ${cost.supplierPercent}%`}
                    tone={cost.supplierPercent == null ? undefined : cost.supplierPercent > 20 ? 'text-danger-400' : cost.supplierPercent > 10 ? 'text-warn-400' : 'text-success-400'}
                  />
                  <Tile label="Making cost" value={rupees(cost.makeCost)} strong={trade} />
                  <Tile label="Making + 10%" value={rupees(cost.makeAt[0][1])} />
                  <Tile label="Making + 20%" value={rupees(cost.makeAt[1][1])} />
                  <Tile label="Suggested" value={rupees(suggested)} strong />
                  <p className="col-span-full text-xs text-steel-400">
                    {cost.supplied
                      ? `Priced on the inward price — the resin, job work, hook, clips and packing are in what the supplier charges; printing and misc are the plant’s own. ${cost.supplierKeeps != null ? `The supplier keeps ${cost.supplierPercent}% over the making cost.` : 'Give the item its build-up on the trading master to see what the supplier keeps.'}`
                      : 'No inward price from the supplier yet: priced on the making cost. Type the inward price to price on it instead.'}
                  </p>
                </div>
              )}
    </>
  );

  if (layout === 'card') {
    /*
     * A phone's card [below 1024 px]: the same cells as the sheet's row, stacked full width with
     * their labels — the costing folded under its Net Total, the 10 / 15 / 20% prices always in
     * reach, the rate, and More for what the row's strip carries.
     */
    const priced = seesCost ? COST_COLUMNS.filter((column) => !['net', 't10', 't15', 't20'].includes(column.key) && (column.key !== 'inward' || trade)) : [];
    return (
      <section className={`rounded-xl border border-line/[0.14] p-3 ${trade ? 'bg-aqua-500/[0.04]' : 'bg-line/[0.02]'}`} data-item-card aria-label={`Item ${n}`}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-steel-50">Item {n}</p>
          <button
            type="button"
            className="grid h-9 w-9 place-items-center rounded-lg text-lg text-steel-400 hover:bg-line/[0.08] hover:text-danger-400 disabled:opacity-30"
            onClick={onRemove}
            disabled={!removable}
            aria-label={`Remove item ${n}`}
            title={removable ? 'Remove this item' : sent ? 'A model comes off a sent quotation through a revision' : 'A quotation needs at least one item'}
          >
            ×
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <CardField label="Hanger model" wide>{cells.model}</CardField>
          <CardField label="Trade / Manufacture">{cells.type}</CardField>
          <CardField label="Material">{cells.material}</CardField>
          <CardField label="Colour">{cells.colour}</CardField>
          <CardField label="Printing">{cells.print}</CardField>
          <CardField label="Hook">{cells.hook}</CardField>
          <CardField label="Clips">{cells.clips}</CardField>
        </div>
        {seesCost && (
          <div className="mt-3 rounded-lg border border-line/[0.14]">
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-sm"
              onClick={() => setCostOpen(!costOpen)}
              aria-expanded={costOpen}
            >
              <span className="font-semibold text-steel-100">Costing <span aria-hidden>{costOpen ? '▾' : '▸'}</span></span>
              <span className="tabular-nums text-steel-300">Net Total <b className="text-steel-50">{cost.base ? rupees(cost.base) : '—'}</b></span>
            </button>
            {costOpen && (
              <div className="grid grid-cols-2 gap-2 border-t border-line/[0.1] p-2 sm:grid-cols-3">
                {priced.map((column) => <CardField key={column.key} label={column.label}>{cells[column.key]}</CardField>)}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 border-t border-line/[0.1] p-2">
              {tiers.map(([percent]) => <CardField key={percent} label={`${percent}%${percent === 10 ? ' floor' : ''}`}>{cells[`t${percent}`]}</CardField>)}
            </div>
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <CardField label="Quoted rate ₹" wide>{cells.price}</CardField>
          <CardField label="Min. pcs">{cells.moq}</CardField>
          <CardField label="Buyer's model no.">{cells.buyerModel}</CardField>
        </div>
        {missingNote && <div className="mt-2">{missingNote}</div>}
        <button type="button" className="mt-2 min-h-9 text-sm font-semibold text-accent" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Less ▾' : 'More — earlier quotes, nudges, floor ▸'}
        </button>
        {open && <div className="mt-2 flex flex-col gap-2">{more}</div>}
      </section>
    );
  }

  return (
    <>
      <tr data-row={index} className={trade ? 'bg-aqua-500/[0.03]' : undefined}>
        {columns.map((column) => (
          <td key={column.key} data-col={column.key} className={`${column.width} ${column.sticky ? 'sticky left-10 z-[1] bg-ink-900' : ''} ${column.key === 'row' ? 'sticky left-0 z-[1] bg-ink-900' : ''}`}>
            {cells[column.key]}
          </td>
        ))}
      </tr>
      {(open || missing) && (
        <tr>
          <td colSpan={columns.length} className="bg-line/[0.02] px-3 py-2">
            <div className="sticky left-3 flex max-w-[calc(100vw-6rem)] flex-col gap-2 lg:max-w-[1300px]">
              {missingNote}
              {open && more}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/** A labelled box on a phone's card or field list: the sheet's cell, with its column name above it. */
function CardField({ label, wide = false, children }) {
  return (
    <div className={`min-w-0 ${wide ? 'col-span-full' : ''}`}>
      <span className="mb-1 block text-xs font-semibold text-aqua-400">{label}</span>
      <div className="overflow-hidden rounded-lg border border-line/[0.16]" style={{ backgroundColor: 'var(--field-bg)' }}>{children}</div>
    </div>
  );
}

/** True from 1024 px up — where the spreadsheet fits; below it the form turns into cards. */
export const SHEET_MIN_WIDTH = '(min-width: 1024px)';
function useWide() {
  const read = () => { try { return window.matchMedia(SHEET_MIN_WIDTH).matches; } catch { return true; } };
  const [wide, setWide] = useState(read);
  useEffect(() => {
    let media;
    try { media = window.matchMedia(SHEET_MIN_WIDTH); } catch { return undefined; }
    const change = () => setWide(media.matches);
    media.addEventListener?.('change', change);
    return () => media.removeEventListener?.('change', change);
  }, []);
  return wide;
}

/**
 * The head and foot of the form: label and value cells in a sheet's row when wide; on a phone,
 * labelled boxes stacked one under the other (two side by side on a small tablet).
 */
function SheetFields({ wide, rows }) {
  if (!wide) {
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {rows.flat().filter(Boolean).map((field) => <CardField key={field.label} label={field.label} wide={field.full}>{field.node}</CardField>)}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="xl-grid w-full border-collapse text-sm">
        <tbody>
          {rows.map((row, at) => (
            <tr key={at}>
              {row.filter(Boolean).map((field) => <HeadCell key={field.label} label={field.label} wide={field.wide}>{field.node}</HeadCell>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Enter moves down the column, Shift+Enter up — as in Excel — and never submits the form from
 * inside the sheet. A dropdown list that is open keeps its own Enter.
 */
function moveInSheet(event) {
  if (event.key !== 'Enter' || event.defaultPrevented) return;
  const target = event.target;
  if (!(target instanceof HTMLElement) || target.tagName === 'BUTTON') return;
  if (target.getAttribute('aria-expanded') === 'true') return;
  const cell = target.closest('td[data-col]');
  const row = target.closest('tr[data-row]');
  if (!cell || !row) return;
  event.preventDefault();
  const sheet = row.closest('tbody');
  const rows = [...sheet.querySelectorAll('tr[data-row]')];
  const next = rows[rows.indexOf(row) + (event.shiftKey ? -1 : 1)];
  next?.querySelector(`td[data-col="${cell.dataset.col}"] input:not([type=checkbox]), td[data-col="${cell.dataset.col}"] select`)?.focus();
}

/**
 * A term picked off its list, or typed: "Other…" turns the cell into a box for a term the list
 * does not have (a buyer's own payment terms), and "List" turns it back. A saved term not on the
 * list opens as typed.
 */
const OTHER = '__other';
export function TermCell({ label, value, choices, onChange, disabled }) {
  const [typing, setTyping] = useState(() => Boolean(value) && !choices.includes(value));
  const box = useRef(null);
  if (typing) {
    return (
      <div className="flex items-center">
        <input
          ref={box}
          className="xl-cell"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          placeholder={`Type the ${label.toLowerCase()}`}
          aria-label={label}
        />
        {!disabled && (
          <button
            type="button"
            className="mr-1 shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold text-steel-400 hover:bg-line/[0.08] hover:text-steel-100"
            onClick={() => { setTyping(false); onChange(choices.includes(value) ? value : choices[0] || ''); }}
            title="Pick from the list instead"
          >
            List
          </button>
        )}
      </div>
    );
  }
  return (
    <select
      className="xl-cell"
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(event) => {
        if (event.target.value !== OTHER) { onChange(event.target.value); return; }
        setTyping(true);
        onChange('');
        requestAnimationFrame(() => box.current?.focus());
      }}
    >
      {!value && <option value="">Choose…</option>}
      {choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
      <option value={OTHER}>Other… (type it)</option>
    </select>
  );
}

/** A label cell and its value cell in the sheet's head — the blue caption the plant's sheet uses. */
function HeadCell({ label, children, wide = false }) {
  return (
    <>
      <th scope="row" className="w-32 whitespace-nowrap bg-flame-500/[0.07] px-2 text-left text-xs font-bold text-aqua-400">{label}</th>
      <td className={wide ? 'min-w-[16rem]' : 'min-w-[10rem]'}>{children}</td>
    </>
  );
}

/**
 * The new-quotation form in one window [Quotations → New quotation]: the document's terms at the
 * top, the models in the middle — each with its costing worked out as it is picked — and the
 * remaining terms and Save at the bottom. Only the list of models scrolls.
 *
 * Marketing sees the same form without the cost: the tiles, the base and the suggested price
 * are the Quotation department's and Admin's [§8]. A rate left blank goes to the Quotation
 * department to price, as before.
 */
export default function QuoteBuilder({ onClose, onSaved, onDetailed, enquiry: givenEnquiry, customer: givenCustomer, quotation: given }) {
  const { canWrite } = useAuth();
  const seesCost = canWrite('pricing');
  /* The spreadsheet from 1024 px up; cards and stacked fields below it, where the sheet does not fit. */
  const wide = useWide();
  /* Costing or editing a saved quotation: every line in the one window, saved together. */
  const editing = Boolean(given);
  const [loaded, setLoaded] = useState(null);
  const sent = Boolean(loaded?.sentAt);

  const [customer, setCustomer] = useState(givenCustomer || '');
  /* The enquiry's buyer by name, for somebody who may quote on the enquiry but not open the customer. */
  const [customerName, setCustomerName] = useState('');
  const [enquiry, setEnquiry] = useState(givenEnquiry || '');
  const [items, setItems] = useState(() => (editing ? [] : [blankItem()]));
  const [markup, setMarkup] = useState(10);
  const [terms, setTerms] = useState({
    paymentTerms: '100% Advance',
    deliveryTerms: 'Ex-factory',
    validUntil: inDays(30),
    freightTerms: 'ex_factory',
    gstPercent: 18,
    isExport: false,
    packing: '',
    remarks: '',
  });
  const [nextNumber, setNextNumber] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const registers = {
    mould: useRegister(mouldsApi.get),
    material: useRegister(materialsApi.get),
    part: useRegister(componentsApi.get),
    traded: useRegister(tradedItemsApi.get),
  };
  const parts = { hook: usePartList('hook'), clip: usePartList('clip'), print: usePartList('print') };
  const printNames = useMemo(() => new Map(parts.print.map((row) => [row._id, row.name])), [parts.print]);

  useEffect(() => {
    if (editing) return undefined;
    let live = true;
    quotationsApi.numbering()
      .then((data) => live && setNextNumber(data?.current?.next || null))
      .catch(() => {});
    return () => { live = false; };
  }, [editing]);

  /* A saved quotation, read whole — its lines with their registers and costing. */
  const givenId = given?._id || given;
  useEffect(() => {
    if (!givenId) return undefined;
    let live = true;
    quotationsApi.get(givenId)
      .then((record) => {
        if (!live) return;
        setLoaded(record);
        setItems((record.lines || []).map(itemFromLine));
        setMarkup(record.lines?.[0]?.markupPercent ?? 10);
        setCustomerName(record.customer?.name || '');
        setTerms({
          paymentTerms: record.paymentTerms || '',
          deliveryTerms: record.deliveryTerms || '',
          validUntil: record.validUntil ? String(record.validUntil).slice(0, 10) : '',
          freightTerms: record.freightTerms || 'ex_factory',
          gstPercent: record.gstPercent ?? 18,
          isExport: Boolean(record.isExport),
          packing: record.packing || '',
          remarks: record.remarks || '',
        });
      })
      .catch((failure) => live && setError(failure.message));
    return () => { live = false; };
  }, [givenId]);

  /* Picking the enquiry brings its models in, unless some have been entered already. */
  useEffect(() => {
    if (!enquiry || editing) return undefined;
    let live = true;
    enquiriesApi.get(enquiry)
      .then((found) => {
        if (!live) return;
        const record = found?.enquiry || found;
        const buyer = record?.customer?._id || record?.customer;
        if (buyer && !customer) setCustomer(buyer);
        setCustomerName(record?.customer?.name || '');
        return resolveItems(itemsFromEnquiry(record)).then((fromEnquiry) => {
          if (!live || !fromEnquiry.length) return;
          setItems((current) => (current.every(isBlank) ? fromEnquiry : current));
        });
      })
      .catch(() => {});
    return () => { live = false; };
    /* The customer is only filled when empty; re-running on it would re-read the enquiry. */
  }, [enquiry]);

  const setTerm = (key) => (event) =>
    setTerms({ ...terms, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  const updateItem = (index) => (next) => setItems(items.map((item, at) => (at === index ? next : item)));
  /*
   * A model named by its code alone — brought in from the enquiry, or typed in the buyer's model
   * box — is looked up on both masters, so the type follows: on the trading master it is a trade
   * line, on the mould register it is made here [utils/quoteBuilder.js `masterMatch`].
   */
  const matchMaster = (code) => buyerCardsApi.models(code).then((reply) => masterMatch(reply?.data || reply || [], code)).catch(() => null);
  const resolveItems = (list) => Promise.all(list.map(async (item) => (
    item.mould || item.tradedItem || !item.modelNumber.trim() ? item : withMaster(item, await matchMaster(item.modelNumber))
  )));
  const resolveItem = (index) => async () => {
    const item = items[index];
    if (!item || item.mould || item.tradedItem || !item.modelNumber.trim()) return;
    const row = await matchMaster(item.modelNumber);
    if (!row) return;
    /* Only if the box still says what was looked up: a name typed over in the meantime stands. */
    setItems((current) => current.map((entry, at) => (at === index && entry.modelNumber === item.modelNumber && !entry.mould && !entry.tradedItem ? withMaster(entry, row) : entry)));
  };
  const removeItem = (index) => setItems(items.length === 1 ? items : items.filter((unused, at) => at !== index));
  const listRef = useRef(null);
  const addItem = () => {
    if (items.length >= MAX_ITEMS) return;
    setItems([...items, blankItem()]);
    requestAnimationFrame(() => {
      if (wide) listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
      /* On a phone the new card is the one before the Add item button. */
      else listRef.current?.querySelector('[data-item-card]:last-of-type')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  /* The cost build-up of an item from the registers already read, for saving it. */
  const costedOf = (item) => costOf(item, {
    tool: item.procurement === TRADE ? undefined : registers.mould(item.mould),
    traded: item.procurement === TRADE ? registers.traded(item.tradedItem) : undefined,
    resin: registers.material(item.materialRef),
    hook: registers.part(item.hookRef),
    clip: registers.part(item.clipRef),
    print: registers.part(item.printRef),
  });
  const savedValidity = loaded?.validUntil ? String(loaded.validUntil).slice(0, 10) : '';
  const termsPayload = () => ({
    paymentTerms: terms.paymentTerms || undefined,
    deliveryTerms: terms.deliveryTerms || undefined,
    freightTerms: terms.freightTerms,
    packing: terms.packing || undefined,
    remarks: terms.remarks || undefined,
    /* A saved quotation's validity goes only when changed: one already past would be refused. */
    validUntil: (editing && terms.validUntil === savedValidity) ? undefined : terms.validUntil || undefined,
    isExport: terms.isExport,
    gstPercent: terms.isExport ? undefined : Number(terms.gstPercent),
  });

  /*
   * Saving a saved quotation: the terms and the list of models first (before it has gone to the
   * buyer), then each model's costing in turn — each answer carries the version the next one
   * needs, so two people costing the same quotation cannot overwrite each other unseen.
   */
  const saveExisting = async (named) => {
    let latest = loaded;
    if (!sent) {
      latest = await quotationsApi.update({
        id: latest._id,
        expectedUpdatedAt: latest.updatedAt,
        ...termsPayload(),
        lines: named.map((item) => (item.lineId
          ? {
            _id: item.lineId,
            modelNumber: item.modelNumber.trim() || undefined,
            colour: item.colour.trim() || undefined,
            moq: item.moq === '' ? undefined : Number(item.moq),
            ...(!seesCost && item.unitPrice !== '' ? { unitPrice: Number(item.unitPrice) } : {}),
          }
          : lineFor(item, { seesCost: false, printName: printNames.get(item.printRef) }))),
      });
    }
    if (seesCost) {
      const ids = (latest.lines || []).map((line) => line._id);
      for (const [at, item] of named.entries()) {
        const lineId = item.lineId || ids[at];
        if (!lineId) continue;
        latest = await quotationsApi.cost({
          id: latest._id,
          expectedUpdatedAt: latest.updatedAt,
          ...costPayload({ ...item, lineId }, { markup, costed: costedOf(item), sent, printName: printNames.get(item.printRef) }),
        });
      }
    }
    return latest;
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = problemWith({ enquiry, customer, items, editing });
    if (problem) { setError(problem); return; }
    const named = items.filter(isNamed);
    setBusy(true);
    setError(null);
    try {
      const saved = editing
        ? await saveExisting(named)
        : await quotationsApi.create({
          /* On the enquiry when there is one; on the buyer alone otherwise. */
          ...(enquiry ? { enquiry } : { customer }),
          ...termsPayload(),
          /* No named rows: the server takes the enquiry's models. */
          lines: named.length
            ? named.map((item) => lineFor(item, { markup: seesCost ? markup : undefined, seesCost, printName: printNames.get(item.printRef), costed: seesCost ? costedOf(item) : undefined }))
            : undefined,
        });
      onSaved(saved);
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  if (editing && !loaded) {
    return <div className="flex flex-1 items-center justify-center text-sm text-steel-400">{error ? <Notice tone="danger">{error}</Notice> : 'Loading the quotation…'}</div>;
  }

  const columns = sheetColumns(seesCost);
  const setTermTo = (key) => (value) => setTerms((current) => ({ ...current, [key]: value }));
  const freightField = {
    label: 'Freight',
    node: (
      <select className="xl-cell" value={terms.freightTerms} onChange={setTerm('freightTerms')} disabled={sent} aria-label="Freight">
        {FREIGHT.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    ),
  };

  return (
    <form onSubmit={submit} className={`-mr-2 flex min-h-0 flex-1 flex-col overflow-y-auto pr-2 lg:mr-0 lg:overflow-hidden lg:pr-0 ${wide ? '' : '[&_.xl-calc]:h-11 [&_.xl-calc]:text-base [&_.xl-cell]:h-11 [&_.xl-cell]:text-base'}`}>
      {/* The head of the sheet — the document's facts, as label and value cells (stacked on a phone). */}
      <div className="shrink-0">
        <SheetFields
          wide={wide}
          rows={[
            [
              editing
                ? { label: 'Party', wide: true, full: true, node: <input className="xl-cell text-steel-300" value={customerName} readOnly aria-label="Customer" /> }
                : { label: 'Party', wide: true, full: true, node: <CustomerSelect value={customer} onChange={(next) => { setCustomer(next || ''); setEnquiry(''); setCustomerName(''); }} fallbackLabel={customerName || undefined} inputClassName="xl-cell" aria-label="Customer" /> },
              editing
                ? { label: 'Enquiry', node: <input className="xl-cell text-steel-300" value={loaded.enquiry?.number || '—'} readOnly aria-label="Enquiry" /> }
                : { label: 'Enquiry', node: <EnquirySelect value={enquiry || undefined} onChange={(next) => setEnquiry(next || '')} customer={customer || undefined} inputClassName="xl-cell" aria-label="Enquiry" /> },
              { label: 'Quote No.', node: <input className="xl-cell text-steel-300" value={editing ? `${loaded.number}${sent ? ' · sent' : ''}` : nextNumber ? `${nextNumber} (next)` : 'Given on save'} readOnly aria-label="Quotation number" title={editing ? undefined : "Given when saved — the next number in the year's sequence"} /> },
              { label: 'Date', node: <input className="xl-cell text-steel-300" value={formatDate(editing ? loaded.createdAt : new Date())} readOnly aria-label="Date" /> },
            ],
            [
              { label: 'Payment terms', wide: true, node: <TermCell label="Payment terms" value={terms.paymentTerms} choices={PAYMENT_TERMS} onChange={setTermTo('paymentTerms')} disabled={sent} /> },
              { label: 'Delivery terms', node: <TermCell label="Delivery terms" value={terms.deliveryTerms} choices={DELIVERY_TERMS} onChange={setTermTo('deliveryTerms')} disabled={sent} /> },
              seesCost
                ? {
                  label: 'Mark-up',
                  node: (
                    <select className="xl-cell" value={markup} onChange={(event) => setMarkup(Number(event.target.value))} aria-label="Margin / Mark-up">
                      {MARKUPS.map((value) => <option key={value} value={value}>{value}%{value === 10 ? ' (minimum)' : ''}</option>)}
                    </select>
                  ),
                }
                : freightField,
              { label: 'Valid until', node: <input type="date" className="xl-cell" min={editing && terms.validUntil === savedValidity ? undefined : inDays(0)} value={terms.validUntil} onChange={setTerm('validUntil')} disabled={sent} aria-label="Valid until" /> },
            ],
          ]}
        />
      </div>

      {/* The models — one row each, the only part that scrolls. */}
      <div className="mt-3 flex shrink-0 items-center justify-between gap-3">
        <p className="text-sm font-bold text-steel-100">
          Quotation items <span className="font-normal text-steel-400">· {items.length} of {MAX_ITEMS}</span>
          <span className="ml-2 hidden text-xs font-normal text-steel-400 md:inline">
            {seesCost
              ? 'Grey cells work themselves out; a typed figure wins over the master. Click 10/15/20% to quote at it. Enter moves down. Costing is internal — the customer PDF shows model, material, photo and rate only.'
              : 'A blank rate goes to the Quotation department to price. Enter moves down.'}
          </span>
        </p>
        <button type="button" className="btn-secondary h-9 px-3 text-sm" onClick={addItem} disabled={items.length >= MAX_ITEMS || sent} title={sent ? 'A model is added to a sent quotation through a revision' : undefined}>+ Add row</button>
      </div>
      {wide ? (
        <div ref={listRef} className="mt-2 overflow-x-auto rounded-lg border border-line/[0.16] lg:min-h-0 lg:flex-1 lg:overflow-y-auto" data-quote-sheet>
          <table className="xl-grid w-max min-w-full table-fixed border-collapse text-sm" onKeyDown={moveInSheet}>
            <thead className="sticky top-0 z-[2] bg-ink-900">
              <tr aria-hidden>
                {columns.map((column, at) => (
                  <th key={column.key} className={`${column.width} bg-ink-900 ${column.key === 'row' ? 'sticky left-0 z-[3]' : ''} ${column.sticky ? 'sticky left-10 z-[3]' : ''}`}>
                    {/* Solid under the tint, so a frozen column hides what scrolls beneath it. */}
                    <div className="flex h-6 items-center justify-center bg-line/[0.08] text-xs font-normal text-steel-500">{at === 0 ? '' : columnLetter(at - 1)}</div>
                  </th>
                ))}
              </tr>
              <tr>
                {columns.map((column) => (
                  <th key={column.key} scope="col" className={`${column.width} bg-ink-900 ${column.key === 'row' ? 'sticky left-0 z-[3]' : ''} ${column.sticky ? 'sticky left-10 z-[3]' : ''}`}>
                    <div className="flex min-h-9 items-center justify-center bg-flame-500/[0.09] px-1.5 py-1 text-center text-xs font-bold leading-tight text-steel-100">{column.label}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <ItemRow
                  key={item.key}
                  index={index}
                  item={item}
                  onChange={updateItem(index)}
                  onResolve={resolveItem(index)}
                  onRemove={() => removeItem(index)}
                  removable={items.length > 1 && !sent}
                  markup={markup}
                  seesCost={seesCost}
                  registers={registers}
                  parts={parts}
                  editing={editing}
                  sent={sent}
                  onDetailed={onDetailed}
                  columns={columns}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* A phone or small tablet: one card per item — the same cells, stacked full width. */
        <div ref={listRef} className="mt-2 space-y-3" data-quote-cards>
          {items.map((item, index) => (
            <ItemRow
              key={item.key}
              layout="card"
              index={index}
              item={item}
              onChange={updateItem(index)}
              onResolve={resolveItem(index)}
              onRemove={() => removeItem(index)}
              removable={items.length > 1 && !sent}
              markup={markup}
              seesCost={seesCost}
              registers={registers}
              parts={parts}
              editing={editing}
              sent={sent}
              onDetailed={onDetailed}
              columns={columns}
            />
          ))}
          <button type="button" className="btn-secondary w-full" onClick={addItem} disabled={items.length >= MAX_ITEMS || sent}>+ Add item</button>
        </div>
      )}

      {/* The rest of the terms, and Save — fixed at the bottom; on a phone, pinned to the screen's foot. */}
      <div className={wide ? 'mt-3 shrink-0' : 'mt-4'}>
        <SheetFields
          wide={wide}
          rows={[[
            seesCost ? freightField : null,
            {
              label: 'GST %',
              node: (
                <div className="flex items-center">
                  <input type="number" min="0" max="100" className="xl-cell xl-num" value={terms.isExport ? '' : terms.gstPercent} onChange={setTerm('gstPercent')} disabled={terms.isExport || sent} aria-label="GST %" />
                  <label className="flex shrink-0 items-center gap-1 px-2 text-xs text-steel-300">
                    <input type="checkbox" checked={terms.isExport} onChange={setTerm('isExport')} disabled={sent} /> Export
                  </label>
                </div>
              ),
            },
            { label: 'Packing', node: <input className="xl-cell" value={terms.packing} onChange={setTerm('packing')} disabled={sent} placeholder="200 pcs per carton" aria-label="Packing" /> },
            { label: 'Remarks', wide: true, full: true, node: <input className="xl-cell" value={terms.remarks} onChange={setTerm('remarks')} disabled={sent} placeholder="Quotation remarks (optional)" aria-label="Remarks" /> },
          ]]}
        />
      </div>
      <div className={wide ? 'mt-3 shrink-0' : 'sticky bottom-0 z-10 -mx-1 mt-3 border-t border-line/[0.1] bg-ink-850 px-1 pb-1 pt-2'} data-save-bar>
        {error && <div className="mb-2"><Notice tone="danger">{error}</Notice></div>}
        <div className="flex items-center justify-end gap-2">
          {!wide && <span className="mr-auto text-xs text-steel-400">{items.length} {items.length === 1 ? 'item' : 'items'}</span>}
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? (seesCost ? 'Save costing' : 'Save quotation') : 'Create quotation'}</button>
        </div>
      </div>
    </form>
  );
}
