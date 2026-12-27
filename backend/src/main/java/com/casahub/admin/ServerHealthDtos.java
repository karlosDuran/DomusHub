package com.casahub.admin;

import com.casahub.ai.AiDtos;
import com.casahub.task.TaskDtos;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public final class ServerHealthDtos {
    private ServerHealthDtos() {}

    public record GpuMetrics(
            boolean available,
            String name,
            Integer tempC,
            Double powerW,
            String pstate,
            Integer vramUsedMb,
            Integer vramTotalMb,
            Integer utilizationPct,
            String status
    ) {}

    public record CpuRamMetrics(
            boolean available,
            String cpuModel,
            Double cpuTempC,
            Double cpuUsagePct,
            Double loadAvg1m,
            Integer ramUsedMb,
            Integer ramTotalMb,
            Long uptimeSeconds,
            String status
    ) {}

    public record DiskMetrics(
            boolean available,
            String mount,
            Double usedGb,
            Double totalGb,
            Double freeGb,
            Integer usedPct,
            String status
    ) {}

    public record StorageMetrics(
            double databaseSizeMb,
            double uploadsSizeMb,
            long uploadsFileCount,
            int taskPhotoRetentionDays
    ) {}

    public record BackupLogResponse(
            Long id,
            OffsetDateTime ranAt,
            String status,
            BigDecimal sizeMb,
            int filesSynced,
            String message
    ) {}

    public record BackupReportRequest(
            @NotBlank @Pattern(regexp = "OK|ERROR") String status,
            BigDecimal sizeMb,
            Integer filesSynced,
            String message
    ) {}

    public record PowerScheduleInfo(
            boolean sleepEnabled,
            String sleepStart,
            String sleepEnd
    ) {}

    public record ServerHealthResponse(
            boolean hostCollectorAvailable,
            boolean hostMetricsStale,
            String hostMetricsCollectedAt,
            GpuMetrics gpu,
            CpuRamMetrics cpuRam,
            DiskMetrics disk,
            AiDtos.AiModelsResponse aiEngine,
            AiDtos.AiQueueStatusResponse aiQueue,
            StorageMetrics storage,
            PowerScheduleInfo powerSchedule,
            TaskDtos.CutoffInfoResponse nextCutoff,
            BackupLogResponse lastBackup,
            List<BackupLogResponse> recentBackups
    ) {}

    public record PurgeResultResponse(
            int retentionDays,
            int deletedPhotos,
            long freedBytes,
            String message
    ) {}
}
