package com.casahub.admin;

import com.casahub.ai.LocalAiService;
import com.casahub.common.AppSettingService;
import com.casahub.config.CasaHubProperties;
import com.casahub.task.TaskCycleService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.*;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Stream;

@Service
public class ServerHealthService {

    private final CasaHubProperties properties;
    private final ObjectMapper objectMapper;
    private final LocalAiService localAiService;
    private final AppSettingService settingService;
    private final TaskCycleService taskCycleService;
    private final BackupLogRepository backupLogRepository;
    private final JdbcTemplate jdbcTemplate;

    public ServerHealthService(
            CasaHubProperties properties,
            ObjectMapper objectMapper,
            LocalAiService localAiService,
            AppSettingService settingService,
            TaskCycleService taskCycleService,
            BackupLogRepository backupLogRepository,
            JdbcTemplate jdbcTemplate
    ) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.localAiService = localAiService;
        this.settingService = settingService;
        this.taskCycleService = taskCycleService;
        this.backupLogRepository = backupLogRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    public ServerHealthDtos.ServerHealthResponse getHealth() {
        HostSnapshot host = readHostMetrics();
        var aiModels = localAiService.listModels();
        var aiQueue = localAiService.getQueueStatus();
        var storage = measureStorage();
        var cutoff = taskCycleService.getCutoffInfo();

        String rawSleepEnabled = settingService.getString("sleep_enabled", "true");
        boolean sleepEnabled = !"false".equalsIgnoreCase(rawSleepEnabled) && !"0".equals(rawSleepEnabled);
        var power = new ServerHealthDtos.PowerScheduleInfo(
                sleepEnabled,
                settingService.getString("sleep_start", "00:00"),
                settingService.getString("sleep_end", "08:00")
        );

        List<ServerHealthDtos.BackupLogResponse> backups = backupLogRepository
                .findTop15ByOrderByRanAtDesc()
                .stream()
                .map(this::toBackupResponse)
                .toList();
        ServerHealthDtos.BackupLogResponse lastBackup = backups.isEmpty() ? null : backups.get(0);

        return new ServerHealthDtos.ServerHealthResponse(
                host.available,
                host.stale,
                host.collectedAt,
                host.gpu,
                host.cpuRam,
                host.disk,
                aiModels,
                aiQueue,
                storage,
                power,
                cutoff,
                lastBackup,
                backups
        );
    }

    @Transactional
    public ServerHealthDtos.BackupLogResponse recordBackupReport(ServerHealthDtos.BackupReportRequest req) {
        BackupLog log = new BackupLog();
        log.setRanAt(OffsetDateTime.now());
        log.setStatus(req.status());
        log.setSizeMb(req.sizeMb() != null ? req.sizeMb().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO);
        log.setFilesSynced(req.filesSynced() != null ? Math.max(0, req.filesSynced()) : 0);
        log.setMessage(req.message() != null ? req.message().trim() : null);
        log = backupLogRepository.save(log);
        return toBackupResponse(log);
    }

    private ServerHealthDtos.BackupLogResponse toBackupResponse(BackupLog b) {
        return new ServerHealthDtos.BackupLogResponse(
                b.getId(),
                b.getRanAt(),
                b.getStatus(),
                b.getSizeMb(),
                b.getFilesSynced(),
                b.getMessage()
        );
    }

    private ServerHealthDtos.StorageMetrics measureStorage() {
        double dbMb = 0.0;
        try {
            Long bytes = jdbcTemplate.queryForObject("SELECT pg_database_size(current_database())", Long.class);
            if (bytes != null) {
                dbMb = round2(bytes / (1024.0 * 1024.0));
            }
        } catch (Exception ignored) {
        }

        AtomicLong uploadBytes = new AtomicLong(0);
        AtomicLong fileCount = new AtomicLong(0);
        String uploadsDir = properties.storage() != null ? properties.storage().uploadsDir() : "/data/uploads";
        Path root = Paths.get(uploadsDir);
        if (Files.isDirectory(root)) {
            try (Stream<Path> walk = Files.walk(root)) {
                walk.filter(Files::isRegularFile).forEach(p -> {
                    fileCount.incrementAndGet();
                    try {
                        uploadBytes.addAndGet(Files.size(p));
                    } catch (IOException ignored) {
                    }
                });
            } catch (IOException ignored) {
            }
        }

        int retentionDays = settingService.getInt("task_photo_retention_days", 0);
        return new ServerHealthDtos.StorageMetrics(
                dbMb,
                round2(uploadBytes.get() / (1024.0 * 1024.0)),
                fileCount.get(),
                retentionDays
        );
    }

    private HostSnapshot readHostMetrics() {
        String pathStr = (properties.storage() != null && properties.storage().hostMetricsFile() != null)
                ? properties.storage().hostMetricsFile()
                : "/data/metrics/host_metrics.json";
        Path file = Paths.get(pathStr);

        if (!Files.isRegularFile(file)) {
            return HostSnapshot.unavailable();
        }

        try {
            JsonNode root = objectMapper.readTree(Files.readString(file));
            String collectedAt = root.path("collected_at").asText(null);
            boolean stale = false;
            if (collectedAt != null && !collectedAt.isBlank()) {
                try {
                    Instant ts = OffsetDateTime.parse(collectedAt).toInstant();
                    stale = Duration.between(ts, Instant.now()).toMinutes() > 5;
                } catch (Exception ignored) {
                }
            }

            JsonNode g = root.path("gpu");
            boolean gpuAvail = g.path("available").asBoolean(false);
            Integer gpuTemp = intOrNull(g, "temp_c");
            Double gpuPower = doubleOrNull(g, "power_w");
            String gpuStatus = "UNKNOWN";
            if (gpuAvail && gpuTemp != null) {
                gpuStatus = gpuTemp >= 82 ? "CRIT" : gpuTemp >= 72 ? "WARN" : "OK";
            } else if (gpuAvail) {
                gpuStatus = "OK";
            }
            var gpu = new ServerHealthDtos.GpuMetrics(
                    gpuAvail,
                    g.path("name").asText("NVIDIA GPU"),
                    gpuTemp,
                    gpuPower,
                    g.path("pstate").asText("—"),
                    intOrNull(g, "vram_used_mb"),
                    intOrNull(g, "vram_total_mb"),
                    intOrNull(g, "utilization_pct"),
                    gpuStatus
            );

            JsonNode c = root.path("cpu_ram");
            boolean cpuAvail = !c.isMissingNode() && !c.isNull();
            Double cpuTemp = doubleOrNull(c, "cpu_temp_c");
            Double cpuUsage = doubleOrNull(c, "cpu_usage_pct");
            Integer ramUsed = intOrNull(c, "ram_used_mb");
            Integer ramTotal = intOrNull(c, "ram_total_mb");
            String cpuStatus = "UNKNOWN";
            if (cpuAvail) {
                double ramPct = (ramUsed != null && ramTotal != null && ramTotal > 0)
                        ? (ramUsed * 100.0 / ramTotal) : 0;
                if ((cpuTemp != null && cpuTemp >= 85) || ramPct >= 92) {
                    cpuStatus = "CRIT";
                } else if ((cpuTemp != null && cpuTemp >= 75) || ramPct >= 82) {
                    cpuStatus = "WARN";
                } else {
                    cpuStatus = "OK";
                }
            }
            var cpuRam = new ServerHealthDtos.CpuRamMetrics(
                    cpuAvail,
                    c.path("cpu_model").asText("CPU"),
                    cpuTemp,
                    cpuUsage,
                    doubleOrNull(c, "load_avg_1m"),
                    ramUsed,
                    ramTotal,
                    c.has("uptime_seconds") && c.path("uptime_seconds").isNumber()
                            ? c.path("uptime_seconds").asLong() : null,
                    cpuStatus
            );

            JsonNode d = root.path("disk");
            boolean diskAvail = !d.isMissingNode() && !d.isNull();
            Integer usedPct = intOrNull(d, "used_pct");
            String diskStatus = "UNKNOWN";
            if (diskAvail && usedPct != null) {
                diskStatus = usedPct >= 90 ? "CRIT" : usedPct >= 80 ? "WARN" : "OK";
            } else if (diskAvail) {
                diskStatus = "OK";
            }
            var disk = new ServerHealthDtos.DiskMetrics(
                    diskAvail,
                    d.path("mount").asText("/"),
                    doubleOrNull(d, "used_gb"),
                    doubleOrNull(d, "total_gb"),
                    doubleOrNull(d, "free_gb"),
                    usedPct,
                    diskStatus
            );

            return new HostSnapshot(true, stale, collectedAt, gpu, cpuRam, disk);
        } catch (Exception e) {
            return HostSnapshot.unavailable();
        }
    }

    private Integer intOrNull(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.path(field).isNull()) return null;
        if (node.path(field).isNumber()) return node.path(field).asInt();
        try {
            return (int) Math.round(Double.parseDouble(node.path(field).asText().trim()));
        } catch (Exception e) {
            return null;
        }
    }

    private Double doubleOrNull(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.path(field).isNull()) return null;
        if (node.path(field).isNumber()) return round2(node.path(field).asDouble());
        try {
            return round2(Double.parseDouble(node.path(field).asText().trim()));
        } catch (Exception e) {
            return null;
        }
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private record HostSnapshot(
            boolean available,
            boolean stale,
            String collectedAt,
            ServerHealthDtos.GpuMetrics gpu,
            ServerHealthDtos.CpuRamMetrics cpuRam,
            ServerHealthDtos.DiskMetrics disk
    ) {
        static HostSnapshot unavailable() {
            return new HostSnapshot(
                    false,
                    false,
                    null,
                    new ServerHealthDtos.GpuMetrics(false, "RTX 3060", null, null, null, null, null, null, "UNKNOWN"),
                    new ServerHealthDtos.CpuRamMetrics(false, "Host CPU", null, null, null, null, null, null, "UNKNOWN"),
                    new ServerHealthDtos.DiskMetrics(false, "/", null, null, null, null, "UNKNOWN")
            );
        }
    }
}
