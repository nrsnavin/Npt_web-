import { UNSENT } from './samplingQueue.js';

/**
 * The sampling queue by road [components/SampleRoads.jsx]: the samples still to go out, grouped by
 * the delivery road set on each buyer in the customer master, so the sample person takes one road
 * at a time. Each road lists its stops — one per buyer, with every sample for them — in the order
 * of the road's areas, then by area and landmark. Buyers with no road come last, to be given one.
 */

export const NO_ROAD = 'none';

const DAY_WORDS = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
export const roadDays = (days = []) => days.map((day) => DAY_WORDS[day] || day).join(', ');

const words = (value) => String(value || '').trim().toLowerCase();

/** Where on the road an area sits, by the road's own list of areas ("Kumar Nagar, SAP Theatre, …"); unknown areas after. */
function placeOnRoad(route, delivery) {
  const along = String(route?.areas || '').split(/[,\n;→>|]+/).map(words).filter(Boolean);
  if (!along.length) return along.length;
  const here = [delivery?.area, delivery?.landmark].map(words).filter(Boolean);
  const at = along.findIndex((stop) => here.some((place) => place.includes(stop) || stop.includes(place)));
  return at === -1 ? along.length : at;
}

/** Still to go out: not closed and not yet sent. `readyOnly` keeps the ones packed and ready. */
export const toDeliver = (row, { readyOnly = false } = {}) => !row.closed && UNSENT.includes(row.queueStatus)
  && (!readyOnly || row.queueStatus === 'ready');

/** The roads, in name order ("Route 1", "Route 2", … read as numbers), then No road set. */
export function roadsOf(rows, { readyOnly = false } = {}) {
  const roads = new Map();
  for (const row of rows.filter((entry) => toDeliver(entry, { readyOnly }))) {
    const route = row.delivery?.route || null;
    const key = route?._id ? String(route._id) : NO_ROAD;
    if (!roads.has(key)) roads.set(key, { key, route, stops: new Map() });
    const road = roads.get(key);
    const buyer = row.customer?._id ? String(row.customer._id) : `sample:${row._id}`;
    if (!road.stops.has(buyer)) {
      road.stops.set(buyer, { key: buyer, customer: row.customer || null, delivery: row.delivery || null, samples: [] });
    }
    road.stops.get(buyer).samples.push(row);
  }
  const ready = (sample) => sample.queueStatus === 'ready';
  return [...roads.values()]
    .map((road) => {
      const stops = [...road.stops.values()]
        .map((stop) => ({
          ...stop,
          samples: [...stop.samples].sort((a, b) => Number(ready(b)) - Number(ready(a)) || String(a.requiredDate || '').localeCompare(String(b.requiredDate || ''))),
          ready: stop.samples.filter(ready).length,
        }))
        .sort((a, b) => placeOnRoad(road.route, a.delivery) - placeOnRoad(road.route, b.delivery)
          || words(a.delivery?.area).localeCompare(words(b.delivery?.area))
          || words(a.delivery?.landmark).localeCompare(words(b.delivery?.landmark))
          || words(a.customer?.name).localeCompare(words(b.customer?.name)));
      const samples = stops.reduce((total, stop) => total + stop.samples.length, 0);
      return { ...road, stops, samples, ready: stops.reduce((total, stop) => total + stop.ready, 0) };
    })
    .sort((a, b) => (a.key === NO_ROAD) - (b.key === NO_ROAD)
      || String(a.route?.name || '').localeCompare(String(b.route?.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
}
