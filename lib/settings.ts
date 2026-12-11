import { q, q1 } from "./db";

// Settings are data, not constants (01 section 6): always read from the table at run time.
export async function setting(key: string): Promise<number> {
  const row = await q1<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
  if (!row) throw new Error(`Missing setting ${key}`);
  return Number(row.value);
}

/** A text setting such as `property_name`. */
export async function settingText(key: string): Promise<string> {
  const row = await q1<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
  if (!row) throw new Error(`Missing setting ${key}`);
  return row.value;
}

export async function allSettings(): Promise<Record<string, string>> {
  const rows = await q<{ key: string; value: string }>("SELECT key, value FROM settings");
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
