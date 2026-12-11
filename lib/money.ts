// Money is NUMERIC(12,2) pesos. Display as ₱15,450.00 everywhere (07 M0-5).
export function peso(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "₱0.00";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "₱0.00";
  const cents = Math.round(Math.abs(n) * 100);
  const whole = Math.floor(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = String(cents % 100).padStart(2, "0");
  return `${n < 0 && cents > 0 ? "-" : ""}₱${whole}.${frac}`;
}
