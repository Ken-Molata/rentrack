"use client";
import { useEffect, useState } from "react";
import { countdown } from "@/lib/time";

export function RetryButton({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return left > 0
    ? <button className="btn btn-secondary btn-sm" type="button" disabled>Retry in {countdown(left)}</button>
    : <button className="btn btn-secondary btn-sm" type="button" onClick={() => window.location.reload()}>Try again</button>;
}
