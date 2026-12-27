package com.casahub.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "casahub")
public record CasaHubProperties(
        String timezone,
        Jwt jwt,
        Storage storage,
        Ai ai,
        Backup backup
) {
    public record Jwt(
            String secret,
            String cookieName,
            int expirationDays,
            boolean secureCookie
    ) {}

    public record Storage(
            String uploadsDir,
            String hostMetricsFile,
            int maxDimension,
            double jpegQuality
    ) {}

    public record Ai(
            String baseUrl,
            String apiKey
    ) {}

    public record Backup(
            String internalToken
    ) {}
}
