#!/usr/bin/env bash
# backup_gdrive.sh — Respaldo diario consistente de CasaHub (PostgreSQL + uploads + CSV gastos)
# hacia Google Drive con rclone (y respaldo local rotativo si rclone aún no está enlazado).
# Cron recomendado (21:45 cada noche, antes de un eventual apagado nocturno):
#   45 21 * * * /home/fer/casahub/scripts/backup_gdrive.sh >> /var/log/casahub_backup.log 2>&1
set -euo pipefail
export TZ="America/Merida"

CASAHUB_DIR="${CASAHUB_DIR:-/home/fer/casahub}"
ENV_FILE="${CASAHUB_DIR}/.env"
LOCAL_BACKUP_DIR="${CASAHUB_DIR}/data/backups"
RCLONE_REMOTE="${RCLONE_REMOTE:-gdrive:CasaHub_Backups}"
API_URL="${CASAHUB_INTERNAL_URL:-http://127.0.0.1:8000/api/internal/backup-report}"

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

DB_USER="${DB_USER:-casahub}"
DB_NAME="${DB_NAME:-casahub}"
BACKUP_INTERNAL_TOKEN="${BACKUP_INTERNAL_TOKEN:-dev-backup-token}"

DATE_TAG=$(date +%F)
MONTH_TAG=$(date +%Y-%m)
TMP_DB="/tmp/casahub_db_${DATE_TAG}.sql.gz"
TMP_CSV="/tmp/casahub_expenses_${MONTH_TAG}.csv"

report_status() {
  local status="$1"
  local size_mb="$2"
  local files_synced="$3"
  local msg="$4"
  local json_payload
  json_payload=$(python3 -c 'import json,sys; print(json.dumps({"status":sys.argv[1],"sizeMb":float(sys.argv[2]),"filesSynced":int(sys.argv[3]),"message":sys.argv[4]}))' "$status" "$size_mb" "$files_synced" "$msg")
  curl -fsS -X POST "$API_URL" \
    -H "Content-Type: application/json" \
    -H "X-Backup-Token: ${BACKUP_INTERNAL_TOKEN}" \
    -d "$json_payload" >/dev/null 2>&1 || true
}

cleanup() {
  rm -f "$TMP_DB" "$TMP_CSV"
}
trap cleanup EXIT

echo "=== [$(date -Iseconds)] Iniciando respaldo CasaHub ==="

# 1. Respaldo consistente en caliente de PostgreSQL
if ! docker exec casahub-db pg_dump -U "$DB_USER" "$DB_NAME" | gzip -9 > "$TMP_DB"; then
  echo "ERROR: Falló pg_dump de casahub-db"
  report_status "ERROR" "0" "0" "Falló pg_dump en casahub-db"
  exit 1
fi

# 2. Exportación CSV mensual de gastos para Google Sheets / Excel
docker exec casahub-db psql -U "$DB_USER" -d "$DB_NAME" -c "\copy (
  SELECT r.purchase_date, r.store_name, r.category, r.mode, r.total_amount, COALESCE(u.name, 'Sin asignar') AS paid_by, COALESCE(r.notes, '') AS notes
  FROM receipts r
  LEFT JOIN users u ON u.id = r.paid_by_user_id
  WHERE to_char(r.purchase_date, 'YYYY-MM') = '${MONTH_TAG}'
  ORDER BY r.purchase_date DESC, r.id DESC
) TO STDOUT WITH CSV HEADER" > "$TMP_CSV" || true

# Calcular tamaño total (DB + uploads)
DB_BYTES=$(stat -c%s "$TMP_DB" 2>/dev/null || echo 0)
UPLOADS_BYTES=$(du -sb "${CASAHUB_DIR}/data/uploads" 2>/dev/null | awk '{print $1}' || echo 0)
UPLOAD_FILES=$(find "${CASAHUB_DIR}/data/uploads" -type f 2>/dev/null | wc -l || echo 0)
TOTAL_MB=$(python3 -c "print(round((${DB_BYTES} + ${UPLOADS_BYTES}) / (1024*1024), 2))")

# Copia local rotativa (14 días)
mkdir -p "$LOCAL_BACKUP_DIR"
cp -f "$TMP_DB" "${LOCAL_BACKUP_DIR}/casahub_db_${DATE_TAG}.sql.gz"
find "$LOCAL_BACKUP_DIR" -name "casahub_db_*.sql.gz" -mtime +14 -delete 2>/dev/null || true

# 3. Subida a Google Drive con rclone si está instalado y configurado
REMOTE_NAME="${RCLONE_REMOTE%%:*}:"
if command -v rclone >/dev/null 2>&1 && rclone listremotes 2>/dev/null | grep -qx "$REMOTE_NAME"; then
  if rclone copy "$TMP_DB" "${RCLONE_REMOTE}/db/" \
    && rclone delete --min-age 30d "${RCLONE_REMOTE}/db/" \
    && rclone copy "${CASAHUB_DIR}/data/uploads" "${RCLONE_REMOTE}/uploads/" \
    && rclone copy "$TMP_CSV" "${RCLONE_REMOTE}/exports/"; then
    MSG="Respaldo en Google Drive (${RCLONE_REMOTE}) OK · DB + ${UPLOAD_FILES} fotos + CSV ${MONTH_TAG}"
    echo "$MSG"
    report_status "OK" "$TOTAL_MB" "$((UPLOAD_FILES + 2))" "$MSG"
  else
    MSG="Respaldo local OK, pero falló la subida con rclone a ${RCLONE_REMOTE}"
    echo "ERROR: $MSG"
    report_status "ERROR" "$TOTAL_MB" "1" "$MSG"
    exit 1
  fi
else
  MSG="Respaldo local OK (${LOCAL_BACKUP_DIR}). Ejecuta 'rclone config' para enlazar remote '${REMOTE_NAME}' con Google Drive."
  echo "$MSG"
  report_status "OK" "$TOTAL_MB" "1" "$MSG"
fi
