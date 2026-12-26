package com.casahub.security;

import com.casahub.common.RateLimitException;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class PinRateLimiter {

    public static final int MAX_ATTEMPTS = 5;
    public static final Duration BLOCK_DURATION = Duration.ofMinutes(5);

    private final ConcurrentHashMap<String, AttemptRecord> attempts = new ConcurrentHashMap<>();
    private final Clock clock = Clock.systemUTC();

    public void checkAllowed(Long userId, String clientIp) {
        checkKey(userKey(userId));
        checkKey(ipKey(clientIp));
    }

    public void recordFailure(Long userId, String clientIp) {
        incrementKey(userKey(userId));
        incrementKey(ipKey(clientIp));
    }

    public void recordSuccess(Long userId, String clientIp) {
        attempts.remove(userKey(userId));
        attempts.remove(ipKey(clientIp));
    }

    public void reset() {
        attempts.clear();
    }

    private void checkKey(String key) {
        AttemptRecord rec = attempts.get(key);
        if (rec == null) {
            return;
        }
        Instant now = clock.instant();
        if (rec.blockedUntil != null) {
            if (now.isBefore(rec.blockedUntil)) {
                long remaining = Math.max(1, Duration.between(now, rec.blockedUntil).toSeconds());
                throw new RateLimitException(
                        "Demasiados intentos fallidos. Espera " + remaining + " segundos antes de volver a intentar.",
                        remaining
                );
            } else {
                attempts.remove(key);
            }
        }
    }

    private void incrementKey(String key) {
        Instant now = clock.instant();
        attempts.compute(key, (k, existing) -> {
            if (existing == null || (existing.blockedUntil != null && !now.isBefore(existing.blockedUntil))) {
                return new AttemptRecord(1, null);
            }
            int nextCount = existing.failures + 1;
            if (nextCount >= MAX_ATTEMPTS) {
                return new AttemptRecord(nextCount, now.plus(BLOCK_DURATION));
            }
            return new AttemptRecord(nextCount, null);
        });
    }

    private String userKey(Long userId) {
        return "user:" + userId;
    }

    private String ipKey(String ip) {
        return "ip:" + (ip != null ? ip : "unknown");
    }

    private record AttemptRecord(int failures, Instant blockedUntil) {}
}
