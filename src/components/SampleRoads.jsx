import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { NO_ROAD, roadDays, roadsOf } from '../utils/sampleRoads.js';
import { formatDate } from '../utils/format.js';
import CustomerName from './CustomerName.jsx';

/**
 * The sampling queue, road by road [utils/sampleRoads.js]: the samples still to go out, grouped by
 * the delivery road on each buyer in the customer master, so the sample person delivers one road
 * at a time. Each road numbers its stops — one per buyer, every sample for them — with the area,
 * landmark and phone; Sample handover on a ready one. Buyers with no road set come last, with a
 * link to set it on the customer.
 */

const STATUS_TONE = {
  ready: 'bg-success-500/15 text-success-400',
  under_process: 'bg-warn-500/15 text-warn-400',
  not_available: 'bg-danger-500/15 text-danger-400',
  received: 'bg-flame-500/10 text-flame-400',
};

const telOf = (phone) => String(phone || '').replace(/[^\d+]/g, '');

export default function SampleRoads({ rows, statuses = [], onHand }) {
  const [readyOnly, setReadyOnly] = useState(true);
  const roads = useMemo(() => roadsOf(rows, { readyOnly }), [rows, readyOnly]);
  const allRoads = useMemo(() => roadsOf(rows), [rows]);
  const waiting = allRoads.reduce((total, road) => total + road.samples, 0) - roads.reduce((total, road) => total + road.samples, 0);
  const labelOf = (key) => statuses.find((entry) => entry.key === key)?.label || key;

  return (
    <section className="space-y-3" aria-label="Samples by road">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <label className="flex items-center gap-2 text-sm text-steel-200">
          <input type="checkbox" className="h-4 w-4 accent-flame-500" checked={readyOnly} onChange={(event) => setReadyOnly(event.target.checked)} />
          Ready to deliver only
        </label>
        {readyOnly && waiting > 0 && <span className="text-xs text-steel-500">{waiting} more still being made — untick to plan with them</span>}
        <button type="button" className="btn-secondary ml-auto px-3 py-1.5 text-xs" onClick={() => window.print()}>Print road list</button>
      </div>

      {roads.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <p className="text-base font-semibold text-steel-200">{readyOnly ? 'Nothing ready to deliver.' : 'No samples to deliver.'}</p>
          <p className="mt-1 text-sm text-steel-500">{readyOnly ? 'Untick Ready to deliver only to see the ones still being made.' : 'Samples still to go out show here, road by road.'}</p>
        </div>
      ) : roads.map((road) => (
        <article key={road.key} className="card overflow-hidden break-inside-avoid" aria-label={road.route?.name || 'No road set'}>
          <header className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line/[0.08] px-4 py-3 ${road.key === NO_ROAD ? 'bg-warn-500/[0.06]' : 'bg-line/[0.03]'}`}>
            <h3 className="text-base font-bold text-steel-50">{road.route?.name || 'No road set'}</h3>
            <span className="text-xs font-semibold text-steel-400">
              {road.stops.length} stop{road.stops.length === 1 ? '' : 's'} · {road.samples} sample{road.samples === 1 ? '' : 's'}{road.ready && road.ready !== road.samples ? ` · ${road.ready} ready` : ''}
            </span>
            {road.route?.days?.length > 0 && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent">Runs {roadDays(road.route.days)}</span>}
            {road.route?.areas && <p className="w-full text-xs text-steel-500">Along: {road.route.areas}</p>}
            {road.key === NO_ROAD && <p className="w-full text-xs text-warn-400">These buyers have no delivery road on the customer master — set it there and they move to their road.</p>}
          </header>
          <ol className="divide-y divide-line/[0.05]">
            {road.stops.map((stop, index) => {
              const where = [stop.delivery?.area, stop.delivery?.landmark, stop.delivery?.city].filter(Boolean).join(' · ');
              return (
                <li key={stop.key} className="flex gap-3 px-4 py-3">
                  <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-flame-500/15 text-xs font-bold text-flame-400">{index + 1}</span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      {stop.customer?._id
                        ? <Link to={`/customers/${stop.customer._id}`} className="font-semibold text-steel-50 hover:text-accent"><CustomerName name={stop.customer.name} /></Link>
                        : <span className="font-semibold text-steel-50">No buyer named</span>}
                      {stop.delivery?.mobile && <a href={`tel:${telOf(stop.delivery.mobile)}`} className="text-xs text-accent hover:underline">{stop.delivery.mobile}</a>}
                      {road.key === NO_ROAD && stop.customer?._id && (
                        <Link to={`/customers/${stop.customer._id}?edit=1`} className="text-xs font-semibold text-warn-400 hover:underline print:hidden">Set the road</Link>
                      )}
                    </div>
                    <p className="text-xs text-steel-400">{where || stop.delivery?.address || 'No area or landmark on the customer'}</p>
                    <ul className="space-y-1">
                      {stop.samples.map((sample) => (
                        <li key={sample._id} className="flex flex-wrap items-center gap-2 text-sm">
                          <Link to={sample.link} className="font-semibold text-steel-100 hover:text-accent">{sample.number}</Link>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[sample.queueStatus] || 'bg-line/[0.06] text-steel-300'}`}>{labelOf(sample.queueStatus)}</span>
                          <span className="min-w-0 flex-1 truncate text-xs text-steel-300">{(sample.models || []).map((item) => [item.model, item.quantity ? `${item.quantity} pc${item.quantity === 1 ? '' : 's'}` : ''].filter(Boolean).join(' — ')).join(', ') || sample.request}</span>
                          {sample.requiredDate && <span className={`text-xs ${sample.late ? 'font-semibold text-danger-400' : 'text-steel-500'}`}>by {formatDate(sample.requiredDate)}</span>}
                          {sample.queueStatus === 'ready' && onHand && (
                            <button type="button" className="btn-secondary px-2.5 py-1 text-xs print:hidden" onClick={() => onHand(sample)}>Sample handover</button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ol>
        </article>
      ))}
    </section>
  );
}
