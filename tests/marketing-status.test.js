/**
 * The enquiry's "Current Marketing Status" — the fourteen options, on the enquiry and on each
 * row of the list [utils/pipeline.js MARKETING_STATUSES, components/MarketingStatusSelect.jsx].
 *
 *   node --test tests/marketing-status.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MARKETING_STATUSES, marketingStatusLabel } from '../src/utils/pipeline.js';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('the twenty-three options, in the order marketing works them — Production Holded Orders, the plant’s seven, Payment pending, then Task Closed', () => {
  assert.deepEqual(MARKETING_STATUSES.map((entry) => entry.label), [
    'Enquiry received', 'Photos to send', 'Photos sent', 'Model selection requested',
    'Sample requested', 'Sample sent', 'Quotation preparing', 'Quotation sent',
    'Pricing discussion', 'Price approved', 'PO awaiting', 'PO received', 'Sales order sent',
    'Production Holded Orders', 'Production', 'Mould', 'Assembling', 'QC', 'Dispatch', 'Part sent', 'LR Copy', 'LR Sent',
    'Payment pending', 'Task Closed',
  ]);
  assert.equal(marketingStatusLabel('po_awaiting'), 'PO awaiting');
});

test('the two that start work say so', () => {
  const starting = MARKETING_STATUSES.filter((entry) => entry.starts).map((entry) => entry.value);
  assert.deepEqual(starting, ['sample_requested', 'quotation_preparing']);
});

test('the enquiry panel and every list row use the same dropdown', () => {
  assert.match(read('components/EnquiryContactPanel.jsx'), /<MarketingStatusSelect enquiry=\{enquiry\} canWrite=\{canWrite\}/);
  const list = read('pages/Enquiries.jsx');
  assert.match(list, /<MarketingStatusSelect enquiry=\{enquiry\} canWrite=\{mayWrite\} onChanged=\{reload\} compact \/>/);
  assert.match(list, /marketingStatus: marketing \|\| undefined/, 'and the list filters by it');
  const select = read('components/MarketingStatusSelect.jsx');
  assert.match(select, /enquiriesApi\.setMarketingStatus\(\{ id: enquiry\._id, status: next, asks: true \}\)/);
  assert.match(select, /setValue\(previous\)/, 'a refusal puts the old value back');
});

test('a status that belongs to a department asks to raise its task; open already, it says so', () => {
  const select = read('components/MarketingStatusSelect.jsx');
  assert.match(select, /if \(reply\?\.meta\?\.suggest \|\| later\.length\) setOffer\(\{ \.\.\.\(reply\.meta\.suggest \|\| \{\}\), later, status: next \}\);/);
  assert.match(select, /`Raise a task for \$\{offer\.departmentLabel\}\?`/);
  assert.match(select, /Only change the status/);
  assert.match(select, /Open it/);
  assert.match(select, /<DepartmentTaskDialog\s+enquiry=\{enquiry\}\s+catalogue=\{catalogue\}\s+kind=\{offer\.kind\}/);
  assert.match(select, /<CloseEnquiryDialog enquiry=\{enquiry\}/);
  assert.match(read('components/CloseEnquiry.jsx'), /export function CloseEnquiryDialog/);
});

test('moved back by Admin: the later open tasks are listed, ticked, to close with a reason or leave', () => {
  const select = read('components/MarketingStatusSelect.jsx');
  assert.match(select, /const later = reply\?\.meta\?\.later \|\| \[\];/);
  assert.match(select, /Moved back — these later tasks are still open/);
  assert.match(select, /workspace\.todos\.adminClose\(\{ id: task\._id, reason \}\)/);
  assert.match(select, /Leave them open/);
  assert.match(select, /Close ticked tasks/);
});

test('the customer form has a Purchase contact, saved as a contact marked Purchase', () => {
  const form = read('pages/Customers.jsx');
  assert.match(form, /name="purchaseContact"\s+title="Purchase contact"/);
  assert.match(form, /designation: 'Purchase'/);
  assert.match(form, /purchaseContact: purchaseContactDefaults\(customer\)/);
});

test('the sample form asks no Required by', () => {
  assert.doesNotMatch(read('components/SampleRequestForm.jsx'), /Required by|register\('requiredDate'\)/);
});
