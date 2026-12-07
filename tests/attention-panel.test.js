/**
 * Questions and answers between departments at the top of the dashboard
 * [components/AttentionPanel.jsx; server: handoff.service `attentionFor`].
 *
 *   node --test tests/attention-panel.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const panel = read('components/AttentionPanel.jsx');

test('a question is answered right there, and the answer goes back as the task done', () => {
  assert.match(panel, /Questions for you/);
  assert.match(panel, /workspace\.todos\.done\(\{ id: task\._id, note: reply \}\)/);
  assert.match(panel, /disabled=\{busy \|\| reply\.trim\(\)\.length < 2\}/);
});

test('a reply shows with the task’s status beside it, and "Got it" clears it', () => {
  assert.match(panel, /Replies to your department/);
  assert.match(panel, /<TaskWorkflow todo=\{task\} onChanged=\{onChanged\} \/>/);
  assert.match(panel, /workspace\.todos\.seen\(task\._id\)/);
});

test('in the dashboard side column on every tab, shut by default behind its tab', () => {
  const page = read('pages/DepartmentDashboard.jsx');
  assert.match(page, /<AttentionSide attention=\{data\.attention\} onChanged=\{reload\} \/>/);
  assert.ok(!/tab === '[a-z]+' && <AttentionSide/.test(page), 'not tied to one tab');
  assert.match(page, /<SideSlot\.Provider value=\{slot\}>/);
  assert.match(page, /<div ref=\{setSlot\}/);
  assert.match(read('pages/OverviewDashboard.jsx'), /<AttentionSide attention=\{desk\.data\.attention\} onChanged=\{refresh\} \/>/);
  const side = read('components/AttentionPanel.jsx');
  assert.match(side, /<SideDrawer storageKey="needs-your-action-open" label="Needs your action" count=\{attentionCount\(attention\)\}>/);
  assert.match(side, /<InSideColumn fallback=\{<AttentionPanel attention=\{attention\} onChanged=\{onChanged\} \/>\}>/, 'off the dashboard, in the page as before');
  const drawer = read('components/SideDrawer.jsx');
  assert.match(drawer, /getItem\(storageKey\) === '1'/, 'shut unless opened before on this device');
});

test('a sales order booked shows under the updates, linked to the order — beside the enquiry when there is one', () => {
  assert.match(panel, /A sales order booked with no enquiry behind it \[server: orderNotices\.service\]/);
  assert.match(panel, /<Link to=\{`\/orders\/\$\{notice\.order\?\._id \|\| notice\.order\}`\} onClick=\{opened\} className="text-accent hover:underline">\{notice\.order\?\.number \|\| 'Sales order'\}<\/Link>/);
  assert.match(panel, /\{notice\.enquiry && notice\.order && \(/, 'both links when the order has an enquiry');
  const profile = read('pages/Profile.jsx');
  assert.match(profile, /a sales order created, a job added to the production, printing or assembly queue, production, printing or assembly completed, and every dispatch with the pieces sent/);
});
