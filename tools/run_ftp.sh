#!/usr/bin/env bash
# Runs the whole Functional Test Plan (JU, KH, JO) automatically and writes the evidence:
#   docs/test-evidence/ftp-run-suite.json   raw Playwright output of the feature and responsive specs
#   docs/test-evidence/ftp-run-plan.json    raw Playwright output of tests/e2e/ftp.spec.ts
#   docs/test-evidence/ftp-github-jobs.json the last runs of the Scheduled jobs workflow (JO-25)
#   docs/test-evidence/ftp/*.jpg            screenshots taken by ftp.spec.ts
#   docs/15-FUNCTIONAL-TEST-RESULTS.md      the filled-in result table, made by tools/ftp_report.py
# Needs the app running on http://localhost:3000 (npm run build, then ./scripts/serve.sh) and PostgreSQL.
set -u
cd "$(dirname "$0")/.."
E=docs/test-evidence
mkdir -p "$E/ftp"
npm run -s db:reset
PLAYWRIGHT_JSON_OUTPUT_NAME="$E/ftp-run-suite.json" npx playwright test --trace off --reporter=json tests/e2e/m*.spec.ts tests/e2e/responsive.spec.ts > /dev/null
PLAYWRIGHT_JSON_OUTPUT_NAME="$E/ftp-run-plan.json" npx playwright test --trace off --reporter=json tests/e2e/ftp.spec.ts > /dev/null
gh run list --workflow jobs.yml -L 10 --json databaseId,status,conclusion,createdAt,event > "$E/ftp-github-jobs.json" 2>/dev/null || echo "[]" > "$E/ftp-github-jobs.json"
python3 tools/ftp_report.py
