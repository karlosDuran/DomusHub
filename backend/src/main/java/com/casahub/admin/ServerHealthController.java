package com.casahub.admin;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/server-health")
public class ServerHealthController {

    private final ServerHealthService serverHealthService;
    private final TaskPhotoRetentionJob retentionJob;

    public ServerHealthController(
            ServerHealthService serverHealthService,
            TaskPhotoRetentionJob retentionJob
    ) {
        this.serverHealthService = serverHealthService;
        this.retentionJob = retentionJob;
    }

    @GetMapping
    public ServerHealthDtos.ServerHealthResponse getHealth() {
        return serverHealthService.getHealth();
    }

    @PostMapping("/purge-task-photos")
    public ServerHealthDtos.PurgeResultResponse purgeOldTaskPhotos() {
        return retentionJob.runPurge();
    }
}
