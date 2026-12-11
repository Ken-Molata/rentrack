// Violation standing rules shared by server and client (03 10.4, 10.8; 08 D13, D18). No database access here.

export type Level = "good" | "warning" | "final_warning" | "suspension_recommended" | "termination_recommended";
export type Thresholds = { final: number; suspension: number; termination: number };

/** 10.4: the level that a count (and a 90-day unpaid balance) reaches. */
export function levelFor(count: number, unpaid90: boolean, t: Thresholds): Level {
  if (unpaid90 || count >= t.termination) return "termination_recommended";
  if (count >= t.suspension) return "suspension_recommended";
  if (count >= t.final) return "final_warning";
  if (count >= 1) return "warning";
  return "good";
}

export const RANK: Record<string, number> = {
  good: 0, warning: 1, final_warning: 2, suspension_recommended: 3, termination_recommended: 4, suspended: 5, banned: 6,
};

/** Staff labels and badge colors (screen AK). */
export const STAFF_STANDING: Record<string, [string, string, string]> = {
  good: ["Good standing", "b-green", "#15803D"],
  warning: ["Warning", "b-yellow", "#A16207"],
  final_warning: ["Final warning", "b-orange", "#C2410C"],
  suspension_recommended: ["Suspension recommended", "b-red", "#B91C1C"],
  termination_recommended: ["Termination recommended", "b-red", "#B91C1C"],
  suspended: ["Suspended", "b-red", "#B91C1C"],
  banned: ["Banned", "b-gray", "#475569"],
};

/** What the vendor sees: never the internal recommendation (08 D13). */
export function vendorStanding(level: string): string {
  if (level === "suspended") return "Suspended";
  if (RANK[level] >= RANK.final_warning) return "Final warning";
  if (level === "warning") return "Warning";
  return "Good standing";
}

/** Record-a-violation preview (screen AK). */
export const NEXT_EFFECT: Record<number, string> = {
  1: "A written warning will be sent.",
  2: "A final warning will be sent and the vendor must acknowledge it.",
  3: "RentTrack will recommend suspension to the Property Manager.",
  4: "RentTrack will recommend termination to the System Administrator.",
};

/** Manual violation types (screen AK select) and their stored type. */
export const MANUAL_TYPES: { label: string; vtype: string }[] = [
  { label: "Space misuse (outside the unit)", vtype: "space_misuse" },
  { label: "Subleasing", vtype: "subleasing" },
  { label: "Safety rule", vtype: "safety_rule" },
  { label: "Sanitation", vtype: "sanitation" },
  { label: "Other building rule", vtype: "other_rule" },
];

export const VTYPE_LABEL: Record<string, string> = {
  late_payment: "Late payment", expired_permit: "Expired permit not renewed", missing_permit: "Missing permit",
  conditional_permit_missed: "Conditional permit missed", space_misuse: "Space misuse", subleasing: "Subleasing",
  safety_rule: "Safety rule", sanitation: "Sanitation", other_rule: "Other building rule",
};

export const VSTATUS: Record<string, [string, string]> = {
  active: ["Active", "b-red"], under_dispute: ["Under dispute", "b-blue"], removed: ["Removed", "b-gray"], expired: ["Expired", "b-gray"],
};

export const MIN_TEXT = 10;
export const REASON_ERR = "Write at least 10 characters.";
export const DESC_ERR = "Describe what happened in at least 10 characters.";

/** Dispute proof (screen AL): PDF, PNG or JPEG up to 5 MB. */
export function disputeFileError(f: { name: string; size: number } | null, maxMb = 5): string {
  if (!f) return "";
  const ext = (f.name.split(".").pop() || "").toLowerCase();
  if (!["pdf", "png", "jpg", "jpeg"].includes(ext)) return `${f.name} can't be used. Attach a PDF, PNG or JPEG.`;
  if (f.size > maxMb * 1048576) return `${f.name} is ${(f.size / 1048576).toFixed(1)} MB. The limit is ${maxMb} MB.`;
  return "";
}

/** Violation photo (screen AK): PNG or JPEG up to 5 MB. */
export function photoFileError(f: { name: string; size: number } | null, maxMb = 5): string {
  if (!f) return "";
  const ext = (f.name.split(".").pop() || "").toLowerCase();
  if (!["png", "jpg", "jpeg"].includes(ext)) return `${f.name} can't be used. Attach a PNG or JPEG.`;
  if (f.size > maxMb * 1048576) return `${f.name} is ${(f.size / 1048576).toFixed(1)} MB. The limit is ${maxMb} MB.`;
  return "";
}
