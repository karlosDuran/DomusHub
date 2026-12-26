package com.casahub.common;

import com.casahub.CasaHubApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.ZonedDateTime;
import java.time.ZoneId;
import java.util.Map;

@RestController
public class HealthController {

    @GetMapping("/api/health")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "app", "CasaHub",
                "timezone", CasaHubApplication.APP_TIMEZONE,
                "serverTime", ZonedDateTime.now(ZoneId.of(CasaHubApplication.APP_TIMEZONE)).toString()
        );
    }
}
