/**
 * Previous / Next on an enquiry through the list it was opened from: the list hands its query,
 * the row's place and the way back; the enquiry page walks it, says where it stands, steps on
 * J / K, asks before leaving unsaved typing, and starts fresh for each enquiry.
 *
 *   node --test tests/enquiry-walk.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('a list row hands the enquiry its list: query, place, and the way back', () => {
  const list = read('pages/Enquiries.jsx');
  assert.match(list, /<Link to=\{`\/enquiries\/\$\{enquiry\._id\}`\} state=\{walkTo\(index\)\}/);
  assert.match(list, /params: \{ \.\.\.filters, sort: sort \|\| undefined \}/, 'the same filters and sort the list asked for');
  assert.match(list, /position: \(page - 1\) \* 25 \+ index \+ 1/);
  assert.match(list, /restore: \{ search, status, marketing, view, page, sort, scroll: window\.scrollY \}/);
  assert.match(list, /const restore = location\.state\?\.restore \|\| null;/, 'Back to list opens it as it was');
  assert.match(list, /window\.scrollTo\(\{ top: restore\.scroll \}\)/);
});

test('the enquiry page walks it: Back to list, Previous, n of N, Next, with the neighbour named', () => {
  const walk = read('components/EnquiryWalk.jsx');
  assert.match(walk, /export const DEFAULT_WALK = \{ params: \{ open: 'true' \} \};/, 'opened from elsewhere: the open enquiries list');
  assert.match(walk, /enquiriesApi\.neighbours\(id, \{ \.\.\.JSON\.parse\(query\), at: walk\.at \|\| undefined \}\)/);
  assert.match(walk, /← Back to list/);
  assert.match(walk, /`\$\{here\} of \$\{near\.total\}`/);
  assert.match(walk, /title=\{near\?\.next \? `Next: \$\{said\(near\.next\)\} \(J\)`/);
  assert.match(walk, /event\.key === 'j' \|\| event\.key === 'J'\) keys\.current\.next\(\)/);
  assert.match(walk, /typing\(event\.target\) \|\| document\.querySelector\('\[role=dialog\]'\)/, 'never while typing or in a dialog');
  assert.match(walk, /!unsaved\(\) \|\| window\.confirm\(LEAVE\)/);
  assert.match(read('api/endpoints.js'), /neighbours: \(id, params\) => api\.get\(`\/enquiries\/\$\{id\}\/neighbours`, \{ params, feedback: false \}\)/);
});

test('each enquiry is its own page, and the walk shows only to whoever reads the enquiry list', () => {
  const page = read('pages/EnquiryDetail.jsx');
  assert.match(page, /return <EnquiryPage key=\{id\} id=\{id\} \/>;/);
  assert.match(page, /\{mayReadEnquiries && <EnquiryWalk id=\{enquiry\._id\} unsaved=\{unsaved\} \/>\}/);
  assert.match(page, /const unsaved = useUnsavedTyping\(pageRef\);/);
});
