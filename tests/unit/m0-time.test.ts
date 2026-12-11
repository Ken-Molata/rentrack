// M0-3 live-time helper, M0-5 money formatting (07 M0).
import { describe, expect, it } from "vitest";
import {
  auditTime, calendarDays, countdown, daysLateLabel, deadlineLabel, headerDate, lateBadge, relativePast, waitingLabel,
} from "@/lib/time";
import { peso } from "@/lib/money";

const NOW = "2026-12-10T15:00:00+08:00"; // Thursday, snapshot day
const ago = (ms: number) => new Date(new Date(NOW).getTime() - ms).toISOString();
const MIN = 60_000, H = 60 * MIN, D = 24 * H;

describe("M0-3 relativePast", () => {
  it("just now", () => expect(relativePast(ago(20_000), NOW)).toBe("just now"));
  it("N min ago", () => expect(relativePast(ago(7 * MIN), NOW)).toBe("7 min ago"));
  it("N h ago (same day)", () => expect(relativePast(ago(3 * H), NOW)).toBe("3 h ago"));
  it("Yesterday", () => expect(relativePast("2026-12-09T20:00:00+08:00", NOW)).toBe("Yesterday"));
  it("Yesterday even under 24 h when the calendar day changed", () =>
    expect(relativePast("2026-12-09T23:30:00+08:00", "2026-12-10T08:00:00+08:00")).toBe("Yesterday"));
  it("N days ago", () => expect(relativePast(ago(4 * D), NOW)).toBe("4 days ago"));
  it("7 days ago is still relative", () => expect(relativePast(ago(7 * D), NOW)).toBe("7 days ago"));
  it("then the date after 7 days", () => expect(relativePast("2026-12-01T09:00:00+08:00", NOW)).toBe("Dec 1"));
  it("other years show the year", () => expect(relativePast("2025-11-30T09:00:00+08:00", NOW)).toBe("Nov 30, 2025"));
  it("works across the Manila midnight, not UTC midnight", () =>
    // 2026-12-10 07:30 Manila is 2026-12-09 23:30 UTC: still "today" in Manila
    expect(relativePast("2026-12-10T07:30:00+08:00", "2026-12-10T09:00:00+08:00")).toBe("1 h ago"));
});

describe("M0-3 other label formats (03 9.6)", () => {
  it("audit times", () => {
    expect(auditTime("2026-12-10T08:01:00+08:00", NOW)).toBe("Today 8:01 AM");
    expect(auditTime("2026-12-09T20:01:00+08:00", NOW)).toBe("Yesterday 8:01 PM");
    expect(auditTime("2026-12-01T08:01:00+08:00", NOW)).toBe("Dec 1, 8:01 AM");
  });
  it("days late and badge colors", () => {
    expect(daysLateLabel("2026-12-09", NOW)).toBe("1 day late");
    expect(daysLateLabel("2026-11-05", NOW)).toBe("35 days late");
    expect(daysLateLabel("2026-12-10", NOW)).toBe("");
    expect(lateBadge("2026-11-25", NOW)).toBe("b-orange"); // 15 days
    expect(lateBadge("2026-11-24", NOW)).toBe("b-red"); // 16 days
  });
  it("deadlines", () => {
    expect(deadlineLabel("2026-12-31", "ends", NOW)).toBe("Ends in 21 days");
    expect(deadlineLabel("2026-12-11", "expiring", NOW)).toBe("Expiring in 1 day");
    expect(deadlineLabel("2026-11-30", "expiring", NOW)).toBe("Expired");
    expect(deadlineLabel("2026-12-01", "ends", NOW)).toBe("Ended");
    expect(deadlineLabel("2026-12-05", "due", NOW)).toBe("Overdue by 5 days");
    expect(deadlineLabel("2026-12-10", "expiring", NOW)).toBe("Expires today");
    expect(deadlineLabel("2026-12-10", "ends", NOW)).toBe("Ends today");
  });
  it("waiting", () => {
    expect(waitingLabel("2026-12-07T10:00:00+08:00", NOW)).toEqual({ text: "Waiting 3 days", overdue: false });
    expect(waitingLabel("2026-12-06T10:00:00+08:00", NOW)).toEqual({ text: "Waiting 4 days", overdue: true });
  });
  it("submitted today", () => expect(waitingLabel("2026-12-10T08:00:00+08:00", NOW).text).toBe("Submitted today"));
  it("header date", () => expect(headerDate(NOW)).toBe("Thursday, December 10, 2026"));
  it("countdown", () => expect(countdown(872)).toBe("14:32"));
});

describe("M0-4 day counts roll over at Manila midnight", () => {
  it("the days-late label goes up by one across midnight", () => {
    const before = "2026-12-10T23:59:50+08:00";
    const after = "2026-12-11T00:00:10+08:00";
    expect(daysLateLabel("2026-12-05", before)).toBe("5 days late");
    expect(daysLateLabel("2026-12-05", after)).toBe("6 days late");
    expect(calendarDays(before, after)).toBe(1);
  });
});

describe("M0-5 money", () => {
  it("formats pesos", () => {
    expect(peso("15450")).toBe("₱15,450.00");
    expect(peso(15450)).toBe("₱15,450.00");
    expect(peso("1234567.5")).toBe("₱1,234,567.50");
    expect(peso("0")).toBe("₱0.00");
    expect(peso("450.005")).toBe("₱450.01");
    expect(peso("-300")).toBe("-₱300.00");
    expect(peso(null)).toBe("₱0.00");
  });
});
