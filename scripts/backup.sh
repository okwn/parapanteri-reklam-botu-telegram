#!/bin/bash
set -euo pipefail

# ppreklambildiri backup script
# Usage: ./backup.sh [docker-compose-project-name]

PRODUCT="${1:-ppreklambildiri}"
COMPOSE_FILE="docker-compose.prod.yml"
BACKUP_DIR="./backups/$(date +%Y-%m-%d)"
CONTAINER="${PRODUCT}_postgres"
DB_NAME="ppreklambildiri"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"

TIMESTAMP=$(date +%H%M%S)
FILENAME="${TIMESTAMP}_${DB_NAME}.sql.gz"
BACKUP_PATH="${BACKUP_DIR}/${FILENAME}"

echo "=== Backing up $DB_NAME ==="
echo "Container: $CONTAINER"
echo "Output: $BACKUP_PATH"

if ! docker compose -f "$COMPOSE_FILE" ps "$CONTAINER" | grep -q "Up"; then
    echo "ERROR: Container $CONTAINER is not running."
    exit 1
fi

docker compose -f "$COMPOSE_FILE" exec "$CONTAINER" pg_dump -U postgres "$DB_NAME" | gzip > "$BACKUP_PATH"

if [ ! -s "$BACKUP_PATH" ]; then
    echo "ERROR: Backup file is empty."
    exit 1
fi

SIZE=$(du -h "$BACKUP_PATH" | cut -f1)
echo "Backup complete: $BACKUP_PATH (${SIZE})"

if ! gunzip -t "$BACKUP_PATH" 2>/dev/null; then
    echo "ERROR: Backup file is corrupted."
    exit 1
fi

echo "Integrity check: OK"

DELETED=0
for old in $(find ./backups -maxdepth 1 -type d -mtime +"$RETENTION_DAYS" 2>/dev/null); do
    echo "Removing old backup directory: $old"
    rm -rf "$old"
    DELETED=$((DELETED + 1))
done

if [ "$DELETED" -gt 0 ]; then
    echo "Removed $DELETED old backup(s)"
fi

echo "=== Backup done ==="
ls -lh "$BACKUP_PATH"