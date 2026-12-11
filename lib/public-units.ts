// Public unit status (03 5.16). Pure, so the page can recompute it in the browser every 30 seconds.
// Inputs never include tenant names, balances or permit status.
import { addDays, calendarDays, mediumDate, todayISO } from "./time";

export type PublicUnit = {
  code: string; floor: number; size: number; rent: number; type: string; loc: string; utilities: string[];
  /** Live lease end ("YYYY-MM-DD"), or null. */
  ends: string | null;
  /** True when staff ended the assignment early: the unit opens on `ends` itself, not the day after. */
  endsEarly: boolean;
  /** Hold deadline of a live reservation, or null. */
  hold: string | null;
  /** The hold no longer lapses on its own (proof in review or confirmed). */
  holdFixed: boolean;
  /** Marked Occupied by staff with no lease (for example under repair). */
  manualOccupied: boolean;
};

export type PublicState = "open" | "soon" | "res" | "occ";

export function publicState(u: PublicUnit, now: number): { st: PublicState; from: string | null } {
  if (u.hold && (u.holdFixed || Date.parse(u.hold) > now)) return { st: "res", from: null };
  if (u.ends) {
    const from = u.endsEarly ? u.ends : addDays(u.ends, 1);
    const left = calendarDays(now, from) - 1;
    if (left < 0) return { st: "open", from: null };
    return { st: left <= 60 ? "soon" : "occ", from };
  }
  if (u.manualOccupied) return { st: "occ", from: null };
  return { st: "open", from: null };
}

export function fromLabel(from: string, now: number): string {
  const n = calendarDays(todayISO(now), from);
  const rel = n > 1 ? `in ${n} days` : n === 1 ? "tomorrow" : n === 0 ? "today" : `${-n} days ago`;
  return `${mediumDate(from)} (${rel})`;
}
