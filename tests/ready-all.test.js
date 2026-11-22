/**
 * The quick way on the Production, Printing and Assembly queues: a tick on each job, Tick all
 * shown, and Ready for all [components/ReadyAll.jsx; server: handoff.service `readyAllOnTask`].
 * And no Required date on any task form — Production's EDD is the one date asked.
 *
 *   node --test tests/ready-all.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('Production and the finishing queues have the tick and Ready for all', () => {
  for (const file of ['ProductionQueueList', 'FinishingQueueList']) {
    const queue = read(`components/${file}.jsx`);
    assert.match(queue, /<ReadyAllBar ready=\{ready\} count=\{shown\.length\} \/>/, file);
    assert.match(queue, /<ReadyTick id=\{row\.task\._id\} ready=\{ready\} \/>/, file);
    assert.match(queue, /const ready = useReadyAll\(shown, async \(\) => \{ await load\(\);/, file);
  }
  const bar = read('components/ReadyAll.jsx');
  assert.match(bar, /Tick all shown/);
  assert.match(bar, /Ready for all/);
  assert.match(bar, /workspace\.todos\.readyAll\(chosen\)/);
  assert.match(read('api/endpoints.js'), /readyAll: \(tasks\) => api\.post\('\/workspace\/todos\/ready-all', \{ tasks \}\)/);
});

test('no Required date on the task form', () => {
  const dialog = read('components/DepartmentTaskDialog.jsx');
  assert.doesNotMatch(dialog, /Required date/);
  assert.doesNotMatch(dialog, /requiredDate/);
});
