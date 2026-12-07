/**
 * The quote as Excel on the screens: Download Excel beside the PDF and on the quotation's own
 * page, the costing register on the Quotations list for whoever may see costing, and the Excel
 * copy ticked in the send dialog.
 *
 *   node --test tests/quote-excel.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('Download Excel sits beside Download PDF, and on the quotation page', () => {
  assert.match(read('api/endpoints.js'), /xlsx: \(id\) => api\.get\(`\/quotations\/\$\{id\}\/xlsx`, \{ responseType: 'blob' \}\)/);
  assert.match(read('components/QuotationPdf.jsx'), /Download PDF\s*<\/button>\s*<QuoteExcelButton quotation=\{quotation\} \/>/);
  assert.match(read('pages/QuotationDetail.jsx'), /<QuoteExcelButton quotation=\{quotation\} label="Excel" \/>/);
  const button = read('components/QuoteExcelButton.jsx');
  assert.match(button, /saveBlob\(await quotationsApi\.xlsx\(quotation\._id\), `\$\{fileNameOf\(quotation\?\.number\)\}\.xlsx`\)/);
});

test('the costing register is offered only where costing is seen', () => {
  assert.match(read('pages/Quotations.jsx'), /\{canWrite\('pricing'\) && <CostingRegisterExport \/>\}/);
  const register = read('components/CostingRegisterExport.jsx');
  assert.match(register, /quotationsApi\.register\(\{ from, to \}\)/);
  assert.match(register, /type="date"/);
  assert.match(read('api/endpoints.js'), /register: \(params\) => api\.get\('\/quotations\/register\.xlsx', \{ params, responseType: 'blob' \}\)/);
});

test('the send dialog sends the Excel copy too, ticked by default', () => {
  const form = read('components/SendQuotationForm.jsx');
  assert.match(form, /const \[excel, setExcel\] = useState\(true\);/);
  assert.match(form, /quotationsApi\.deliver\(\{ id: quotation\._id, \.\.\.channels, closeTask, excel \}\)/);
  assert.match(form, /Send the Excel copy too/);
  assert.match(form, /\{preview\.excelAttachment && \(/, 'only when the server offers it');
});
