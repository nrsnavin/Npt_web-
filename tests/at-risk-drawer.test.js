/**
 * The orders at risk as a side drawer on every dashboard [components/DeliveryRisk.jsx `AtRiskSide`]:
 * hidden by default behind a slim arrow tab with the count; a click shows the orders at risk only.
 *
 *   node --test tests/at-risk-drawer.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('the drawer is shut by default, opened by its arrow tab, and remembered', () => {
  const risk = read('components/DeliveryRisk.jsx');
  assert.match(risk, /export function AtRiskSide\(\)/);
  assert.match(risk, /showLabel=\{`Show the orders at risk \(\$\{rows\.length\}\)`\}/);
  assert.match(risk, /hideLabel="Hide the orders at risk"/);
  assert.match(risk, /if \(!rows\.length\) return null;/, 'nothing at risk: no tab');
  const drawer = read('components/SideDrawer.jsx');
  assert.match(drawer, /getItem\(storageKey\) === '1'/);
  assert.match(drawer, /<span aria-hidden className="text-lg leading-none">‹<\/span>/);
});

test('every dashboard carries it — desks and the overview — and no inline panel is left', () => {
  const dashboard = read('pages/DepartmentDashboard.jsx');
  assert.match(dashboard, /<div className="min-w-0 flex-1">\{page\}<\/div>/);
  assert.match(dashboard, /<AtRiskSide \/>/);
  assert.doesNotMatch(dashboard, /RISK_DESKS/);
  assert.doesNotMatch(read('pages/OverviewDashboard.jsx'), /DeliveryRiskPanel/);
});
