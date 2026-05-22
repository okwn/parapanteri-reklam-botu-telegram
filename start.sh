#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=== Starting ppreklambildiri ==="

if [ ! -f .env ]; then
    echo "ERROR: .env file not found. Run: cp .env.example .env && nano .env"
    exit 1
fi

docker compose -f docker-compose.prod.yml up -d --build

echo ""
echo "=== Service Status ==="
docker compose -f docker-compose.prod.yml ps

echo ""
echo "=== Health Checks ==="
sleep 5

API_HEALTH=$(curl -sf http://localhost:4201/health || echo "FAIL")
WEB_HEALTH=$(curl -sf http://localhost:4202/ || echo "FAIL")
WORKER_HEALTH=$(curl -sf http://localhost:4203/health || echo "FAIL")

echo "API (4201):    $API_HEALTH"
echo "Web (4202):    $WEB_HEALTH"
echo "Worker (4203): $WORKER_HEALTH"

echo ""
if [ "$API_HEALTH" = "FAIL" ]; then
    echo "WARNING: API not healthy. Check logs: docker compose -f docker-compose.prod.yml logs api"
fi

echo "Done. Dashboard: http://localhost:4202"