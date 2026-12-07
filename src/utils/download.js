/**
 * Saving a file fetched through the API (it needs the session's token, so a plain link cannot
 * fetch it): an object URL, a click on a hidden link, and the URL freed once the browser has it.
 */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** NP/26-27/001 → NP-26-27-001: a slash is not allowed in a file name. */
export const fileNameOf = (number, fallback = 'quotation') => String(number || fallback).replace(/[^A-Za-z0-9-]+/g, '-');
