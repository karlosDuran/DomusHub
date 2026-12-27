package com.casahub;

import com.casahub.admin.BackupLogRepository;
import com.casahub.common.AppSettingService;
import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase8ServerHealthBackupIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @TempDir
    static Path tempDir;

    private static Path metricsFile;

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        metricsFile = tempDir.resolve("host_metrics.json");
        registry.add("casahub.storage.uploads-dir", () -> tempDir.resolve("uploads").toAbsolutePath().toString());
        registry.add("casahub.storage.host-metrics-file", () -> metricsFile.toAbsolutePath().toString());
        registry.add("casahub.backup.internal-token", () -> "secret-phase8-token");
        registry.add("casahub.ai.base-url", () -> "http://127.0.0.1:1/v1");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PinRateLimiter pinRateLimiter;
    @Autowired private BackupLogRepository backupLogRepository;
    @Autowired private AppSettingService appSettingService;

    private Cookie adminCookie;
    private Cookie memberCookie;

    @BeforeEach
    void setup() throws Exception {
        pinRateLimiter.reset();
        backupLogRepository.deleteAll();
        Files.deleteIfExists(metricsFile);

        User admin = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.ADMIN)
                .findFirst()
                .orElseThrow();
        User member = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER)
                .findFirst()
                .orElseThrow();

        adminCookie = loginAs(admin.getId(), "0000");
        memberCookie = loginAs(member.getId(), "1234");
    }

    private Cookie loginAs(Long userId, String pin) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("userId", userId, "pin", pin))))
                .andExpect(status().isOk())
                .andReturn();
        String setCookie = res.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).isNotNull();
        String prefix = "casahub_token=";
        int start = setCookie.indexOf(prefix);
        int end = setCookie.indexOf(';', start);
        String val = end > 0 ? setCookie.substring(start + prefix.length(), end) : setCookie.substring(start + prefix.length());
        return new Cookie("casahub_token", val);
    }

    @Test
    void internalBackupReportRequiresValidTokenAndPersistsHistory() throws Exception {
        String body = objectMapper.writeValueAsString(Map.of(
                "status", "OK",
                "sizeMb", 42.5,
                "filesSynced", 18,
                "message", "Respaldo diario completado en Google Drive"
        ));

        // Missing or wrong token -> 401
        mockMvc.perform(post("/api/internal/backup-report")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_BACKUP_TOKEN"));

        mockMvc.perform(post("/api/internal/backup-report")
                        .header("X-Backup-Token", "wrong-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());

        // Valid token -> 201 Created
        mockMvc.perform(post("/api/internal/backup-report")
                        .header("X-Backup-Token", "secret-phase8-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OK"))
                .andExpect(jsonPath("$.sizeMb").value(42.5))
                .andExpect(jsonPath("$.filesSynced").value(18));

        assertThat(backupLogRepository.count()).isEqualTo(1);
    }

    @Test
    void serverHealthRequiresAdminParsesHostMetricsAndRespectsPhotoRetention() throws Exception {
        // Member cannot access /api/admin/server-health -> 403
        mockMvc.perform(get("/api/admin/server-health").cookie(memberCookie))
                .andExpect(status().isForbidden());

        // Write simulated host_metrics.json from Ubuntu RTX 3060 host collector
        String metricsJson = """
                {
                  "collected_at": "%s",
                  "gpu": {
                    "available": true,
                    "name": "NVIDIA GeForce RTX 3060",
                    "temp_c": 41,
                    "power_w": 11.4,
                    "pstate": "P8",
                    "vram_used_mb": 1240,
                    "vram_total_mb": 12288,
                    "utilization_pct": 2
                  },
                  "cpu_ram": {
                    "cpu_model": "AMD Ryzen 7",
                    "cpu_temp_c": 46.5,
                    "cpu_usage_pct": 12.3,
                    "load_avg_1m": 0.45,
                    "ram_used_mb": 4800,
                    "ram_total_mb": 32768,
                    "uptime_seconds": 86400
                  },
                  "disk": {
                    "mount": "/",
                    "used_gb": 120.5,
                    "total_gb": 915.0,
                    "free_gb": 794.5,
                    "used_pct": 13
                  }
                }
                """.formatted(OffsetDateTime.now().toString());
        Files.writeString(metricsFile, metricsJson);

        mockMvc.perform(get("/api/admin/server-health").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hostCollectorAvailable").value(true))
                .andExpect(jsonPath("$.hostMetricsStale").value(false))
                .andExpect(jsonPath("$.gpu.available").value(true))
                .andExpect(jsonPath("$.gpu.tempC").value(41))
                .andExpect(jsonPath("$.gpu.pstate").value("P8"))
                .andExpect(jsonPath("$.gpu.status").value("OK"))
                .andExpect(jsonPath("$.cpuRam.cpuModel").value("AMD Ryzen 7"))
                .andExpect(jsonPath("$.cpuRam.status").value("OK"))
                .andExpect(jsonPath("$.disk.freeGb").value(794.5))
                .andExpect(jsonPath("$.disk.status").value("OK"))
                .andExpect(jsonPath("$.storage.databaseSizeMb", greaterThan(0.0)));

        // Purge task photos when retention = 0 -> deletes 0
        appSettingService.updateSettings(Map.of("task_photo_retention_days", 0), 1L);
        mockMvc.perform(post("/api/admin/server-health/purge-task-photos").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.retentionDays").value(0))
                .andExpect(jsonPath("$.deletedPhotos").value(0));
    }
}
