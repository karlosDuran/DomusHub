package com.casahub.admin;

import com.casahub.CasaHubApplication;
import com.casahub.common.AppSettingService;
import com.casahub.config.CasaHubProperties;
import com.casahub.task.TaskPhoto;
import com.casahub.task.TaskPhotoRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Optional weekly cleanup of old Kanban task evidence photos ONLY when
 * task_photo_retention_days > 0. Never deletes receipts or warranties.
 */
@Component
public class TaskPhotoRetentionJob {

    private static final Logger log = LoggerFactory.getLogger(TaskPhotoRetentionJob.class);

    private final AppSettingService settingService;
    private final TaskPhotoRepository taskPhotoRepository;
    private final CasaHubProperties properties;

    public TaskPhotoRetentionJob(
            AppSettingService settingService,
            TaskPhotoRepository taskPhotoRepository,
            CasaHubProperties properties
    ) {
        this.settingService = settingService;
        this.taskPhotoRepository = taskPhotoRepository;
        this.properties = properties;
    }

    @Scheduled(cron = "0 30 3 * * SUN", zone = CasaHubApplication.APP_TIMEZONE)
    public void scheduledPurge() {
        var res = runPurge();
        if (res.deletedPhotos() > 0) {
            log.info("Purga semanal de fotos de tareas: {} eliminadas ({} bytes liberados).",
                    res.deletedPhotos(), res.freedBytes());
        }
    }

    @Transactional
    public ServerHealthDtos.PurgeResultResponse runPurge() {
        int retentionDays = settingService.getInt("task_photo_retention_days", 0);
        if (retentionDays <= 0) {
            return new ServerHealthDtos.PurgeResultResponse(
                    retentionDays,
                    0,
                    0L,
                    "Purga automática desactivada (task_photo_retention_days = 0). No se borró ninguna foto."
            );
        }

        OffsetDateTime cutoff = OffsetDateTime.now().minusDays(retentionDays);
        List<TaskPhoto> expired = taskPhotoRepository.findByCreatedAtBefore(cutoff);
        if (expired.isEmpty()) {
            return new ServerHealthDtos.PurgeResultResponse(
                    retentionDays,
                    0,
                    0L,
                    "No hay fotos de tareas con más de " + retentionDays + " días."
            );
        }

        String uploadsDir = properties.storage() != null ? properties.storage().uploadsDir() : "/data/uploads";
        Path uploadsRoot = Paths.get(uploadsDir).toAbsolutePath().normalize();
        long freedBytes = 0L;

        for (TaskPhoto photo : expired) {
            if (photo.getFilePath() != null && !photo.getFilePath().isBlank()) {
                Path target = uploadsRoot.resolve(photo.getFilePath()).normalize();
                if (target.startsWith(uploadsRoot) && Files.isRegularFile(target)) {
                    try {
                        freedBytes += Files.size(target);
                        Files.deleteIfExists(target);
                    } catch (IOException ex) {
                        log.warn("No se pudo eliminar archivo {}: {}", target, ex.getMessage());
                    }
                }
            }
        }

        taskPhotoRepository.deleteAll(expired);
        return new ServerHealthDtos.PurgeResultResponse(
                retentionDays,
                expired.size(),
                freedBytes,
                "Se eliminaron " + expired.size() + " fotos de tareas anteriores a " + retentionDays + " días (recibos y garantías intactos)."
        );
    }
}
