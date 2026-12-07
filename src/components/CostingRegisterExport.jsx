import { useState } from 'react';
import { quotations as quotationsApi } from '../api/endpoints.js';
import { Field, Modal, Notice } from './ui.jsx';
import { saveBlob } from '../utils/download.js';

/**
 * The costing register as Excel — the plant's 'Entry 26-27' tab: one row per model quoted between
 * two dates, with Gram, Price, sub total, JobWork, Hook, clips, Printing, packing, Net Total and
 * the 10 / 15 / 20% prices [server: services/quotationXlsx.js]. The cost base, so offered only to
 * whoever may see costing — Admin and the Quotation department; the server refuses anyone else.
 */
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const monthAgo = () => new Date(Date.now() - 30 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export default function CostingRegisterExport() {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);

  const download = async (event) => {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    try {
      saveBlob(await quotationsApi.register({ from, to }), `quote-register-${from}-to-${to}.xlsx`);
      setOpen(false);
    } catch (failure) {
      setProblem(failure.message || 'The register could not be made');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)} title="Every model quoted in the dates, with its costing — as Excel">
        Costing register
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Costing register (Excel)" description="One row per model quoted, with the costing behind each price — the Entry sheet's columns.">
        <form className="space-y-4" onSubmit={download}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From" required>
              <input type="date" required className="input" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
            </Field>
            <Field label="To" required>
              <input type="date" required className="input" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
            </Field>
          </div>
          <p className="text-xs text-steel-400">Quotations raised in these dates, withdrawn ones left out. It carries the cost of every line — keep it inside the plant.</p>
          {problem && <Notice>{problem}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Preparing…' : 'Download Excel'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
