#!/bin/bash
# Safe deploy for the cPanel server. Run as the app user (pronesto):  bash deploy-safe.sh
# - no --accept-data-loss (prisma stops and asks if a change would delete data)
# - no demo-user seeding
# - same build flags that work on this server

set -eo pipefail
# The braces make bash read the whole script first, so "git pull" can safely update this file while it runs.
{
cd /home/pronesto/app
source ~/nodevenv/app/22/bin/activate

echo "[1/5] Pulling latest code..."
# These files are rebuilt on this server; a changed copy here would stop "git pull". Nothing hand-written is touched.
git checkout -- src/generated package-lock.json
before=$(git rev-parse HEAD)
git pull --ff-only origin main

echo "[2/5] Installing packages..."
# Only when the package list changed (or nothing is installed yet): npm install is slow on this server.
if [ ! -e node_modules/next ] || ! git diff --quiet "$before" HEAD -- package.json package-lock.json; then
  npm install --include=dev
else
  echo "Packages unchanged."
fi
npx prisma generate

echo "[3/5] Syncing database schema (safe mode)..."
npx prisma db push

echo "[4/5] Building (website + API; the mobile app is not built here)..."
# The whole output goes to build.log, so the real error is never cut off.
if ! NODE_OPTIONS="--dns-result-order=ipv4first --max-old-space-size=2048" npx next build --webpack > build.log 2>&1; then
  tail -60 build.log
  echo "BUILD FAILED. The full output is in $(pwd)/build.log. The site was not restarted."
  exit 1
fi
tail -25 build.log

echo "[5/5] Restarting app..."
mkdir -p tmp
touch tmp/restart.txt

echo "Done. Site restarted."
exit 0
}
