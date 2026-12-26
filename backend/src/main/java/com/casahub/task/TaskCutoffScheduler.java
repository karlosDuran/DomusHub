package com.casahub.task;

import com.casahub.CasaHubApplication;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class TaskCutoffScheduler {

    private static final Logger log = LoggerFactory.getLogger(TaskCutoffScheduler.class);

    private final TaskCycleService cycleService;

    public TaskCutoffScheduler(TaskCycleService cycleService) {
        this.cycleService = cycleService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartupRecoverMissedCutoffs() {
        try {
            int recovered = cycleService.recoverMissedCutoffs();
            if (recovered > 0) {
                log.info("Recuperación al arranque: se ejecutaron {} cortes pendientes.", recovered);
            }
        } catch (Exception e) {
            log.error("Error recuperando cortes pendientes al arranque", e);
        }
    }

    @Scheduled(cron = "0 * * * * *", zone = CasaHubApplication.APP_TIMEZONE)
    public void checkScheduledCutoffs() {
        try {
            cycleService.recoverMissedCutoffs();
        } catch (Exception e) {
            log.error("Error en verificación programada de cortes Kanban", e);
        }
    }
}
