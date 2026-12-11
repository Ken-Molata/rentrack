"use client";
import { useRouter } from "next/navigation";

export function PeriodSelect({ value }: { value: string }) {
  const router = useRouter();
  return (
    <select className="input" style={{ width: 160, height: 40 }} aria-label="Period" value={value} onChange={(e) => router.push(`/admin/health?period=${e.target.value}`)}>
      <option value="today">Today</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option>
    </select>
  );
}
