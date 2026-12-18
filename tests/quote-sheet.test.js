/**
 * The quote preparation form as a spreadsheet, after the plant's Entry sheet: column letters,
 * one row per model with dropdown cells, the cost columns and their worked-out cells, the
 * 10 / 15 / 20% cells that set the rate, and Enter moving down a column.
 *
 *   node --test tests/quote-sheet.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const sheet = read('components/QuoteBuilder.jsx');

test('the Entry sheet’s columns, cost ones only for whoever sees costing', () => {
  for (const label of ['Hanger model', 'Trade / Manufacture', 'Material', 'Colour', 'Printing', 'Hook', 'Clips', 'Quoted rate ₹', 'Min. pcs', "Buyer's model no."]) {
    assert.ok(sheet.includes(`label: '${label}'`) || sheet.includes(`label: "${label}"`), label);
  }
  for (const label of ['Gram', '₹ / kg', 'Sub total', 'Job work', 'Hook ₹', 'Clips ₹', 'Print ₹', 'Packing ₹', 'Misc ₹', 'Inward ₹', 'Net Total', '10%', '15%', '20%']) {
    assert.ok(sheet.includes(`label: '${label}'`), label);
  }
  assert.match(sheet, /\.\.\.\(seesCost \? COST_COLUMNS : \[\]\)/, 'marketing never sees a cost column');
  assert.match(sheet, /\{at === 0 \? '' : columnLetter\(at - 1\)\}/, 'A, B, C… along the top');
});

test('dropdown cells: model, type, material, printing, hook and clips; the head’s terms too', () => {
  assert.match(sheet, /<MasterModelSelect[\s\S]*?inputClassName="xl-cell"/);
  assert.match(sheet, /<MaterialSelect value=\{item\.materialRef\}[^>]*inputClassName="xl-cell"/);
  assert.match(sheet, /<option value=\{OFF\}>Not in price<\/option>/, 'hook and clips: out of the price by the dropdown');
  assert.match(sheet, /value === OFF \? tick\(item, flag, false\) : tick\(pick\(item, key, value\), flag, true\)/);
  assert.match(sheet, /<TermCell label="Payment terms" value=\{terms\.paymentTerms\} choices=\{PAYMENT_TERMS\}/);
  assert.match(sheet, /<TermCell label="Delivery terms" value=\{terms\.deliveryTerms\} choices=\{DELIVERY_TERMS\}/);
  assert.match(sheet, /<option value=\{OTHER\}>Other… \(type it\)<\/option>/, 'a term the list does not have can be typed');
  assert.match(sheet, /useState\(\(\) => Boolean\(value\) && !choices\.includes\(value\)\)/, 'a saved term off the list opens as typed');
  assert.match(sheet, /<CustomerSelect[\s\S]*?inputClassName="xl-cell" aria-label="Customer"/);
  assert.match(read('components/Combobox.jsx'), /className=\{inputClassName\}/);
});

test('worked-out cells, a typed figure winning, and a tier click setting the rate', () => {
  assert.match(sheet, /sub: <div className="xl-calc"/);
  assert.match(sheet, /net: <div className="xl-calc font-bold/);
  assert.match(sheet, /placeholder=\{reg\('jobWorkCost'\)\} onChange=\{figure\('jobWorkCost'\)\}/, 'blank shows the master’s figure; typed wins');
  assert.match(sheet, /onClick=\{\(\) => set\('unitPrice'\)\(price\.toFixed\(2\)\)\}/);
  assert.match(sheet, /<TickCostCell label="Packing" checked=\{item\.withPacking\}/);
});

test('Enter moves down the column, Shift+Enter up, and never submits from the sheet', () => {
  assert.match(sheet, /onKeyDown=\{moveInSheet\}/);
  assert.match(sheet, /event\.preventDefault\(\);\s*const sheet = row\.closest\('tbody'\)/);
  assert.match(sheet, /rows\.indexOf\(row\) \+ \(event\.shiftKey \? -1 : 1\)/);
  assert.match(read('index.css'), /\.xl-cell \{[\s\S]*focus:ring-success-500/, 'the green outline on the cell being typed in');
});

test('on a phone or small tablet: cards per item, stacked fields, costing folded, Save pinned', () => {
  assert.match(sheet, /export const SHEET_MIN_WIDTH = '\(min-width: 1024px\)';/);
  assert.match(sheet, /const wide = useWide\(\);/);
  assert.match(sheet, /\{wide \? \(/, 'the spreadsheet only where it fits');
  assert.match(sheet, /layout="card"/);
  assert.match(sheet, /if \(layout === 'card'\) \{/);
  assert.match(sheet, /const \[costOpen, setCostOpen\] = useState\(false\);/, 'costing folded by default');
  assert.match(sheet, /Net Total <b className="text-steel-50">\{cost\.base \? rupees\(cost\.base\) : '—'\}<\/b>/, 'Net Total showing while folded');
  assert.match(sheet, /\{tiers\.map\(\(\[percent\]\) => <CardField key=\{percent\}/, '10 / 15 / 20% always in reach');
  assert.match(sheet, /'sticky bottom-0 z-10/, 'Create quotation pinned to the foot');
  assert.match(sheet, /\[&_\.xl-cell\]:text-base/, '16 px text, so an iPhone does not zoom on a tap');
  assert.match(sheet, /function SheetFields\(\{ wide, rows \}\)/, 'head and foot stack as labelled boxes');
});
