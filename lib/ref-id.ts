/** Reference ID shown on the 500 page, e.g. RT-8F2A-91C4. Derived from Next's error digest so the log row matches. */
export function refId(digest?: string): string {
  let h = 0x811c9dc5;
  for (const ch of digest ?? String(Date.now())) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  let h2 = h ^ 0x5bd1e995;
  h2 = Math.imul(h2, 0x01000193) >>> 0;
  const hex = (h.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).toUpperCase();
  return `RT-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}
