import { useState } from 'react';
import { quotations as quotationsApi } from '../api/endpoints.js';
import { fileNameOf, saveBlob } from '../utils/download.js';

/**
 * Download Excel: the quote as an Excel sheet, laid out as the plant's '26-27 Quote' tab — the
 * same form as the PDF, with the model photos [server: services/quotationXlsx.js]. No cost on it.
 */
export default function QuoteExcelButton({ quotation, className = 'btn-secondary', label = 'Download Excel' }) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      saveBlob(await quotationsApi.xlsx(quotation._id), `${fileNameOf(quotation?.number)}.xlsx`);
    } catch {
      /* The reason is said by the request's own message. */
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={className} onClick={download} disabled={busy || !quotation?._id} title="The quote as an Excel sheet, with the model photos">
      {busy ? 'Preparing Excel…' : label}
    </button>
  );
}
