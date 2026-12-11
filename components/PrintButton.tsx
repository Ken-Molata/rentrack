"use client";
// Opens the browser's print dialog; "Save as PDF" gives the statement file without a PDF library.
export function PrintButton({ label }: { label: string }) {
  return <button className="btn btn-secondary no-print" type="button" onClick={() => window.print()}>{label}</button>;
}
