#!/usr/bin/env bash
# Start the built app on port 3000 in the Asia/Manila time zone (used by the e2e tests).
cd "$(dirname "$0")/.."
exec env TZ=Asia/Manila npx next start -p 3000
