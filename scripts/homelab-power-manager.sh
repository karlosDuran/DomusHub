#!/usr/bin/env bash
# homelab-power-manager.sh — Lee sleep_enabled, sleep_start y sleep_end (formato 24h)
# desde PostgreSQL de CasaHub y ejecuta rtcwake cuando llega la hora de apagado.
# Se instala en /usr/local/sbin/homelab-power-manager.sh y corre por cron root cada minuto:
#   * * * * * /usr/local/sbin/homelab-power-manager.sh
set -euo pipefail
export TZ="America/Merida"

LOG_FILE="/var/log/homelab-power.log"

# Evitar apagado en bucle si el servidor acaba de encender (< 5 minutos de uptime)
UPTIME_SEC=$(awk '{print int($1)}' /proc/uptime)
if [ "$UPTIME_SEC" -lt 300 ]; then
  exit 0
fi

# Verificar que casahub-db esté corriendo
if ! docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'casahub-db'; then
  exit 0
fi

query_setting() {
  local key="$1"
  docker exec casahub-db psql -U casahub -d casahub -tAq \
    -c "SELECT trim(both '\"' from setting_value::text) FROM app_settings WHERE setting_key='${key}';" \
    2>/dev/null | head -n 1 | tr -d '[:space:]'
}

SLEEP_ENABLED=$(query_setting "sleep_enabled")
SLEEP_START=$(query_setting "sleep_start")
SLEEP_END=$(query_setting "sleep_end")

# Modo 24 horas: si sleep_enabled es false, no apagar nunca
if [ "$SLEEP_ENABLED" = "false" ] || [ "$SLEEP_ENABLED" = "0" ]; then
  exit 0
fi

# Validar formato estricto 24h HH:MM
if [[ ! "$SLEEP_START" =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]] || [[ ! "$SLEEP_END" =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]]; then
  exit 0
fi

# Si inicio y fin son iguales, tratar como 24h sin apagado
if [ "$SLEEP_START" = "$SLEEP_END" ]; then
  exit 0
fi

NOW_HM=$(date +%H:%M)
if [ "$NOW_HM" != "$SLEEP_START" ]; then
  exit 0
fi

# Calcular el próximo despertar en epoch (hoy si aún no pasa, mañana si ya pasó)
NOW_EPOCH=$(date +%s)
WAKE_EPOCH=$(date +%s -d "today ${SLEEP_END}")
if [ "$WAKE_EPOCH" -le $((NOW_EPOCH + 60)) ]; then
  WAKE_EPOCH=$(date +%s -d "tomorrow ${SLEEP_END}")
fi

echo "$(date -Iseconds) - Apagado programado (${SLEEP_START} -> ${SLEEP_END}). Despertar RTC: $(date -d "@$WAKE_EPOCH" -Iseconds)" >> "$LOG_FILE"
/usr/sbin/rtcwake -m off -u -t "$WAKE_EPOCH"
