package com.casahub.admin;

import com.casahub.common.BusinessRuleException;
import com.casahub.config.CasaHubProperties;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@RestController
@RequestMapping("/api/internal")
public class InternalBackupController {

    private final CasaHubProperties properties;
    private final ServerHealthService serverHealthService;

    public InternalBackupController(
            CasaHubProperties properties,
            ServerHealthService serverHealthService
    ) {
        this.properties = properties;
        this.serverHealthService = serverHealthService;
    }

    @PostMapping("/backup-report")
    public ResponseEntity<ServerHealthDtos.BackupLogResponse> reportBackup(
            @RequestHeader(value = "X-Backup-Token", required = false) String providedToken,
            @Valid @RequestBody ServerHealthDtos.BackupReportRequest req
    ) {
        String expected = properties.backup() != null ? properties.backup().internalToken() : null;
        if (expected == null || expected.isBlank() || providedToken == null
                || !MessageDigest.isEqual(
                        expected.getBytes(StandardCharsets.UTF_8),
                        providedToken.getBytes(StandardCharsets.UTF_8))) {
            throw new BusinessRuleException(
                    "INVALID_BACKUP_TOKEN",
                    "Token interno de respaldo inválido.",
                    HttpStatus.UNAUTHORIZED
            );
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(serverHealthService.recordBackupReport(req));
    }
}
