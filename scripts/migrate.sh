#!/bin/bash
set -euo pipefail

PRODUCT="${1:-ppreklambildiri}"
SERVICE="${2:-${PRODUCT}_api}"

echo "Running migrations for $PRODUCT via $SERVICE..."

docker compose -f docker-compose.prod.yml exec "$SERVICE" pnpm exec prisma migrate deploy

echo "Migrations complete."