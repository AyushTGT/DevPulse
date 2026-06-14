#!/bin/sh
set -e

cd "$(dirname "$0")/.."

if [ -z "$DATABASE_URL" ]; then
  export DATABASE_URL="postgresql://devpulse:devpulse_dev@localhost:5432/devpulse"
fi

echo "Running migrations against: $DATABASE_URL"
cd backend && npm run migrate
