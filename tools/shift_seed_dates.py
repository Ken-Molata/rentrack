"""Shift every date in the RentTrack seed so the snapshot day (2026-12-10) becomes another day.

Usage:
  python3 tools/shift_seed_dates.py seed/renttrack_demo_seed.sql seed/renttrack_demo_seed.today.sql
  python3 tools/shift_seed_dates.py IN OUT --to 2027-02-15

Every 'YYYY-MM-DD' in a quoted SQL literal (with or without a time or offset) moves by the same number of days,
so all gaps between events stay the same. Billing periods such as '2026-12' move by the same number of whole
months. Owner birthdates (all before 2010) are left alone. Permit and document numbers are not quoted dates and
are not touched.

Limit: due dates move by days, so after a shift they may not fall on the 5th. The demo still works because every
check compares dates. Load the shifted file into a fresh database; never commit it.
"""
import argparse, datetime as dt, re, sys

SNAPSHOT = dt.date(2026, 12, 10)

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--to', help='target day, YYYY-MM-DD (default: today)')
a = ap.parse_args()
target = dt.date.fromisoformat(a.to) if a.to else dt.date.today()
days = (target - SNAPSHOT).days
months = (target.year - SNAPSHOT.year) * 12 + (target.month - SNAPSHOT.month)

def shift_date(m):
    d = dt.date.fromisoformat(m.group(1)) + dt.timedelta(days=days)
    return "'" + d.isoformat() + m.group(2) + "'"

def shift_period(m):
    y, mo = int(m.group(1)), int(m.group(2))
    k = y * 12 + (mo - 1) + months
    return "'%04d-%02d'" % (k // 12, k % 12 + 1)

DATE = re.compile(r"'(\d{4}-\d{2}-\d{2})((?:[ T][0-9:.]+)?(?:[+-]\d{2}(?::?\d{2})?)?)'")
PERIOD = re.compile(r"'(\d{4})-(\d{2})'")
BIRTHDATE_BEFORE = '2010-01-01'  # every owner birthdate in the seed is earlier; every event date is later

out = []
for line in open(a.src, encoding='utf-8'):
    line = DATE.sub(lambda m: m.group(0) if m.group(1) < BIRTHDATE_BEFORE else shift_date(m), line)
    line = PERIOD.sub(shift_period, line)
    out.append(line)
open(a.dst, 'w', encoding='utf-8').write(''.join(out))
print(f'shifted by {days} days and {months} months: snapshot {SNAPSHOT} -> {target}', file=sys.stderr)
