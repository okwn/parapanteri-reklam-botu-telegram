#!/bin/bash
set -euo pipefail

# ppreklambildiri restore script
# Usage: ./restore.sh [docker-compose-project-name]

PRODUCT="${1:-ppreklambildiri}"
COMPOSE_FILE="docker-compose.prod.yml"
CONTAINER="${PRODUCT}_postgres"
DB_NAME="ppreklambildiri"
BACKUP_DIR="./backups"

echo "=== Restore Script for $DB_NAME ==="
echo ""

echo "Available backups:"
if [ -d "$BACKUP_DIR" ]; then
    find "$BACKUP_DIR" -name "*.sql.gz" -type f -printf "%T+ %p\n" 2>/dev/null | sort -r | head -20 || echo "No backups found"
else
    echo "No backups found in $BACKUP_DIR"
fi

echo ""
read -p "Full path to .sql.gz backup file: " BACKUP_FILE

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
    echo "ERROR: File not found: $BACKUP_FILE"
    exit 1
fi

if ! gunzip -t "$BACKUP_FILE" 2>/dev/null; then
    echo "ERROR: Not a valid gzip file: $BACKUP_FILE"
    exit 1
fi

echo ""
echo "WARNING: This will DROP all data in '$DB_NAME' and restore from:"
echo "  $BACKUP_FILE"
echo ""
read -p "Type 'yes' to confirm: " CONFIRM

if [ "$CONFIRM" != "yes" ]; then
    echo "Aborted."
    exit 0
fi

echo ""
echo "Terminating existing connections..."
docker compose -f "$COMPOSE_FILE" exec "$CONTAINER" psql -U postgres -d postgres -c \
    "SELECT pg_terminate_backend(pg_stat_activity.pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" \
    2>/dev/null || true

echo "Dropping and recreating $DB_NAME..."
docker compose -f "$COMPOSE_FILE" exec "$CONTAINER" psql -U postgres -d postgres -c \
    "DROP DATABASE IF EXISTS $DB_NAME WITH (FORCE);" 2>/dev/null
docker compose -f "$COMPOSE_FILE" exec "$CONTAINER" psql -U postgres -d postgres -c \
    "CREATE DATABASE $DB_NAME;"

echo "Restoring..."
gunzip -c "$BACKUP_FILE" | docker compose -f "$COMPOSE_FILE" exec -T "$CONTAINER" psql -U postgres -d "$DB_NAME"

ROW_COUNT=$(docker compose -f "$COMPOSE_FILE" exec -T "$CONTAINER" psql -U postgres -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM \"User\";" 2>/dev/null | tr -d '[:space:]')
echo "Verification: User table has $ROW_COUNT row(s)"

echo ""
echo "=== Restore complete ==="
echo "IMPORTANT: Restart all services:"
echo "  docker compose -f $COMPOSE_FILE restart"