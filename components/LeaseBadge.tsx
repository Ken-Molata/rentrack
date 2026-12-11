// Lease status badge for screens M and N: Ends in N days (live) within 60 days, else Active, Conditional, Ended, Terminated.
import { EndsBadge } from "./Live";

export function LeaseBadge({ r, today }: { r: { status: string; end_date: string }; today: string }) {
  if (r.status === "terminated") return <span className="badge b-red"><span className="dot" />Terminated</span>;
  if (r.status === "ended") return <span className="badge b-gray"><span className="dot" />Ended</span>;
  const left = (Date.parse(r.end_date) - Date.parse(today)) / 86_400_000;
  if (left <= 60) return <EndsBadge end={r.end_date} />;
  if (r.status === "conditional") return <span className="badge b-yellow"><span className="dot" />Conditional</span>;
  return <span className="badge b-green"><span className="dot" />Active</span>;
}
