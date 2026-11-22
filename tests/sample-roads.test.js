/**
 * The sampling queue by road [utils/sampleRoads.js, components/SampleRoads.jsx]: samples still to
 * go out, grouped by the buyer's delivery road from the customer master; one stop per buyer, in
 * the order of the road's areas; no road last.
 *
 *   node --test tests/sample-roads.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NO_ROAD, roadDays, roadsOf, toDeliver } from '../src/utils/sampleRoads.js';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const avinashi = { _id: 'r2', name: 'Route 2 · Avinashi Road', areas: 'Kumar Nagar, SAP Theatre, Anupparpalayam', days: ['mon', 'thu'] };
const palladam = { _id: 'r10', name: 'Route 10 · Palladam Road', areas: '', days: [] };
const kangeyam = { _id: 'r1', name: 'Route 1 · Kangeyam Road', areas: '', days: [] };
const sample = (id, buyer, route, area, status = 'ready', extra = {}) => ({
  _id: id, number: `SMP-${id}`, queueStatus: status, closed: false, link: `/samples/${id}`,
  customer: { _id: buyer, name: `Buyer ${buyer}` }, delivery: { route, area, landmark: null, city: 'Tiruppur' }, ...extra,
});

test('samples group by road, roads in number order, no road last', () => {
  const roads = roadsOf([
    sample('1', 'a', palladam, 'Veerapandi'),
    sample('2', 'b', null, 'Somewhere'),
    sample('3', 'c', avinashi, 'Anupparpalayam'),
    sample('4', 'd', kangeyam, 'CTC'),
  ]);
  assert.deepEqual(roads.map((road) => road.route?.name || NO_ROAD), ['Route 1 · Kangeyam Road', 'Route 2 · Avinashi Road', 'Route 10 · Palladam Road', NO_ROAD]);
});

test('one stop per buyer, in the order of the road’s areas; ready samples first', () => {
  const [road] = roadsOf([
    sample('1', 'far', avinashi, 'Anupparpalayam'),
    sample('2', 'near', avinashi, 'Kumar Nagar', 'under_process'),
    sample('3', 'mid', avinashi, 'SAP Theatre'),
    sample('4', 'near', avinashi, 'Kumar Nagar', 'ready'),
  ]);
  assert.deepEqual(road.stops.map((stop) => stop.customer._id), ['near', 'mid', 'far']);
  assert.deepEqual(road.stops[0].samples.map((entry) => entry._id), ['4', '2'], 'the ready one first');
  assert.deepEqual([road.samples, road.ready], [4, 3]);
});

test('only what is still to go out; Ready to deliver only keeps the packed ones', () => {
  const rows = [
    sample('1', 'a', avinashi, 'Kumar Nagar', 'ready'),
    sample('2', 'b', avinashi, 'Kumar Nagar', 'under_process'),
    sample('3', 'c', avinashi, 'Kumar Nagar', 'sent'),
    sample('4', 'd', avinashi, 'Kumar Nagar', 'ready', { closed: true }),
  ];
  assert.equal(roadsOf(rows)[0].samples, 2);
  assert.equal(roadsOf(rows, { readyOnly: true })[0].samples, 1);
  assert.equal(toDeliver(rows[2]), false);
  assert.equal(roadDays(['mon', 'thu']), 'Mon, Thu');
});

test('the queue has a List / By road switch; the road view hands over a ready sample', () => {
  const queue = read('components/SamplingWorkQueue.jsx');
  assert.match(queue, /\[\['list', 'List'\], \['roads', 'By road'\]\]/);
  assert.match(queue, /<SampleRoads rows=\{shown\} statuses=\{statuses\} onHand=\{setHanding\} \/>/);
  const roads = read('components/SampleRoads.jsx');
  assert.match(roads, /Ready to deliver only/);
  assert.match(roads, /Sample handover/);
  assert.match(roads, /Set the road/);
  assert.match(read('pages/CustomerDetail.jsx'), /get\('edit'\) === '1'/);
});
