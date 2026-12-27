#!/usr/bin/env bash
# host_metrics.sh — Collector ligero en host Ubuntu (cron cada minuto).
# Escribe métricas de RTX 3060, Ryzen 7/RAM y SSD en data/metrics/host_metrics.json
# (montado solo lectura en casahub-app sin exponer Docker socket ni GPU al contenedor web).
# Cron sugerido:
#   * * * * * /home/fer/casahub/scripts/host_metrics.sh
set -euo pipefail

CASAHUB_DIR="${CASAHUB_DIR:-/home/fer/casahub}"
OUT_DIR="${CASAHUB_DIR}/data/metrics"
OUT_FILE="${OUT_DIR}/host_metrics.json"
TMP_FILE="${OUT_DIR}/host_metrics.json.tmp"

mkdir -p "$OUT_DIR"

python3 - <<'PYEOF' > "$TMP_FILE"
import datetime, glob, json, os, shutil, subprocess, time

def read_file(path):
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            return f.read()
    except Exception:
        return ""

# 1. GPU (nvidia-smi)
gpu = {"available": False}
if shutil.which("nvidia-smi"):
    try:
        out = subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=name,temperature.gpu,power.draw,pstate,memory.used,memory.total,utilization.gpu",
                "--format=csv,noheader,nounits",
            ],
            stderr=subprocess.DEVNULL,
            timeout=5,
            text=True,
        ).strip().splitlines()[0]
        parts = [p.strip() for p in out.split(",")]
        if len(parts) >= 7:
            def to_int(v):
                try:
                    return int(round(float(v)))
                except Exception:
                    return None
            def to_float(v):
                try:
                    return round(float(v), 1)
                except Exception:
                    return None
            gpu = {
                "available": True,
                "name": parts[0],
                "temp_c": to_int(parts[1]),
                "power_w": to_float(parts[2]),
                "pstate": parts[3],
                "vram_used_mb": to_int(parts[4]),
                "vram_total_mb": to_int(parts[5]),
                "utilization_pct": to_int(parts[6]),
            }
    except Exception:
        pass

# 2. CPU model
cpu_model = "CPU"
for line in read_file("/proc/cpuinfo").splitlines():
    if line.lower().startswith("model name"):
        cpu_model = line.split(":", 1)[1].strip()
        break

# CPU usage (200ms delta on /proc/stat)
def cpu_times():
    line = read_file("/proc/stat").splitlines()[0].split()[1:]
    vals = [int(x) for x in line[:8]]
    idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
    return sum(vals), idle

t1, i1 = cpu_times()
time.sleep(0.2)
t2, i2 = cpu_times()
dt = max(1, t2 - t1)
cpu_usage_pct = round(100.0 * (dt - (i2 - i1)) / dt, 1)

# CPU temp (prefer k10temp / zenpower / coretemp hwmon, fallback thermal_zone)
cpu_temp_c = None
preferred = ("k10temp", "zenpower", "coretemp", "amdgpu")
for hw in sorted(glob.glob("/sys/class/hwmon/hwmon*")):
    name = read_file(os.path.join(hw, "name")).strip().lower()
    if any(p in name for p in preferred):
        for tf in sorted(glob.glob(os.path.join(hw, "temp*_input"))):
            raw = read_file(tf).strip()
            if raw.isdigit() and int(raw) > 0:
                cpu_temp_c = round(int(raw) / 1000.0, 1)
                break
        if cpu_temp_c is not None:
            break

if cpu_temp_c is None:
    for tz in sorted(glob.glob("/sys/class/thermal/thermal_zone*/temp")):
        raw = read_file(tz).strip()
        if raw.isdigit() and int(raw) > 1000:
            cpu_temp_c = round(int(raw) / 1000.0, 1)
            break

# RAM & Load & Uptime
mem = {}
for line in read_file("/proc/meminfo").splitlines():
    parts = line.split()
    if len(parts) >= 2:
        mem[parts[0].rstrip(":")] = int(parts[1])
ram_total_mb = int(round(mem.get("MemTotal", 0) / 1024))
ram_avail_mb = int(round(mem.get("MemAvailable", mem.get("MemFree", 0)) / 1024))
ram_used_mb = max(0, ram_total_mb - ram_avail_mb)

load_avg_1m = None
try:
    load_avg_1m = round(float(read_file("/proc/loadavg").split()[0]), 2)
except Exception:
    pass

uptime_seconds = None
try:
    uptime_seconds = int(float(read_file("/proc/uptime").split()[0]))
except Exception:
    pass

# 3. Disk SSD (/mnt/ssd if mounted, else /)
disk_mount = "/mnt/ssd" if os.path.ismount("/mnt/ssd") else "/"
st = os.statvfs(disk_mount)
total_gb = round((st.f_blocks * st.f_frsize) / (1024 ** 3), 1)
free_gb = round((st.f_bavail * st.f_frsize) / (1024 ** 3), 1)
used_gb = round(max(0.0, total_gb - free_gb), 1)
used_pct = int(round((used_gb / total_gb) * 100)) if total_gb > 0 else 0

payload = {
    "collected_at": datetime.datetime.now().astimezone().isoformat(),
    "gpu": gpu,
    "cpu_ram": {
        "cpu_model": cpu_model,
        "cpu_temp_c": cpu_temp_c,
        "cpu_usage_pct": cpu_usage_pct,
        "load_avg_1m": load_avg_1m,
        "ram_used_mb": ram_used_mb,
        "ram_total_mb": ram_total_mb,
        "uptime_seconds": uptime_seconds,
    },
    "disk": {
        "mount": disk_mount,
        "used_gb": used_gb,
        "total_gb": total_gb,
        "free_gb": free_gb,
        "used_pct": used_pct,
    },
}
print(json.dumps(payload, ensure_ascii=False))
PYEOF

chmod 644 "$TMP_FILE"
mv -f "$TMP_FILE" "$OUT_FILE"
