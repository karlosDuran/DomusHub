package com.casahub;

import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import com.fasterxml.jackson.databind.JsonNode;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase1IntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @TempDir
    static Path tempUploadsDir;

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("casahub.storage.uploads-dir", () -> tempUploadsDir.toAbsolutePath().toString());
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PinRateLimiter pinRateLimiter;

    @BeforeEach
    void resetLimiter() {
        pinRateLimiter.reset();
    }

    @Test
    void healthAndSeededProfilesWorkWithoutLeakingPinHash() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.timezone").value("America/Merida"));

        MvcResult res = mockMvc.perform(get("/api/auth/profiles"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(7))))
                .andExpect(jsonPath("$[0].role").value("ADMIN"))
                .andReturn();

        String body = res.getResponse().getContentAsString();
        assertThat(body).doesNotContain("pinHash");
        assertThat(body).doesNotContain("pin_hash");
    }

    @Test
    void pinLoginSetsHttpOnlyCookieAndAllowsMeAndChangePinAndLogout() throws Exception {
        User admin = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.ADMIN)
                .findFirst()
                .orElseThrow();

        // Unauthenticated /me returns 401
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        // Login with default PIN 0000
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("userId", admin.getId(), "pin", "0000"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(admin.getId()))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(header().string("Set-Cookie", allOf(
                        containsString("casahub_token="),
                        containsString("HttpOnly"),
                        containsString("SameSite=Lax")
                )))
                .andReturn();

        Cookie authCookie = extractCookie(loginResult, "casahub_token");
        assertThat(authCookie).isNotNull();

        // Authenticated /me works
        mockMvc.perform(get("/api/auth/me").cookie(authCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(admin.getName()))
                .andExpect(jsonPath("$.appName").value("CasaHub"));

        // Change PIN 0000 -> 2468 and revert back 2468 -> 0000 so other tests keep predictable state
        mockMvc.perform(post("/api/auth/change-pin")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("currentPin", "0000", "newPin", "2468"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePin").value(false));

        // Old PIN fails
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("userId", admin.getId(), "pin", "0000"))))
                .andExpect(status().isUnauthorized());

        // New PIN succeeds
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("userId", admin.getId(), "pin", "2468"))))
                .andExpect(status().isOk());

        // Restore admin PIN to 0000 for test isolation
        mockMvc.perform(post("/api/auth/change-pin")
                        .cookie(authCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("currentPin", "2468", "newPin", "0000"))))
                .andExpect(status().isOk());

        // Logout clears cookie
        mockMvc.perform(post("/api/auth/logout").cookie(authCookie))
                .andExpect(status().isOk())
                .andExpect(header().string("Set-Cookie", containsString("Max-Age=0")));
    }

    @Test
    void pinRateLimiterBlocksAfterFiveFailures() throws Exception {
        User member = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER)
                .findFirst()
                .orElseThrow();

        String payload = objectMapper.writeValueAsString(Map.of("userId", member.getId(), "pin", "9999"));

        for (int i = 0; i < PinRateLimiter.MAX_ATTEMPTS; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());
        }

        // 6th attempt is rate limited (429) even with correct PIN
        String validPayload = objectMapper.writeValueAsString(Map.of("userId", member.getId(), "pin", "1234"));
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validPayload))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }

    @Test
    void adminEndpointsEnforceRoleAndAllowUserAndSettingsManagement() throws Exception {
        User admin = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.ADMIN)
                .findFirst()
                .orElseThrow();
        User member = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER)
                .findFirst()
                .orElseThrow();

        Cookie memberCookie = loginAs(member.getId(), "1234");
        Cookie adminCookie = loginAs(admin.getId(), "0000");

        // Member gets 403 on admin endpoints
        mockMvc.perform(get("/api/admin/users").cookie(memberCookie))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(get("/api/admin/settings").cookie(memberCookie))
                .andExpect(status().isForbidden());

        // Admin can list users & update settings
        mockMvc.perform(get("/api/admin/users").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(7))));

        mockMvc.perform(put("/api/admin/settings")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("cfe_dac_monthly_limit_kwh", 850))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cfe_dac_monthly_limit_kwh").value(850));

        // Admin cannot demote the last active ADMIN
        mockMvc.perform(put("/api/admin/users/" + admin.getId())
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", admin.getName(),
                                "role", "MEMBER",
                                "avatarColor", "#2563EB",
                                "avatarInitials", "AD",
                                "active", true
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("LAST_ADMIN"));
    }

    @Test
    void imageUploadValidatesMagicBytesResizesAndProtectsMediaEndpoint() throws Exception {
        User admin = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.ADMIN)
                .findFirst()
                .orElseThrow();
        Cookie adminCookie = loginAs(admin.getId(), "0000");

        // Reject spoofed file with fake .jpg name
        MockMultipartFile spoofed = new MockMultipartFile(
                "file", "fake.jpg", "image/jpeg", "esto no es una imagen real".getBytes(StandardCharsets.UTF_8)
        );
        mockMvc.perform(multipart("/api/media/upload")
                        .file(spoofed)
                        .param("type", "tasks")
                        .cookie(adminCookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_IMAGE_TYPE"));

        // Upload valid oversized 1800x900 PNG -> must resize to 1280x640 JPEG
        BufferedImage img = new BufferedImage(1800, 900, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.BLUE);
        g.fillRect(0, 0, 1800, 900);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);

        MockMultipartFile validPng = new MockMultipartFile(
                "file", "evidencia.png", "image/png", baos.toByteArray()
        );

        MvcResult uploadRes = mockMvc.perform(multipart("/api/media/upload")
                        .file(validPng)
                        .param("type", "tasks")
                        .cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.width").value(1280))
                .andExpect(jsonPath("$.height").value(640))
                .andExpect(jsonPath("$.originalFormat").value("PNG"))
                .andExpect(jsonPath("$.url", startsWith("/api/media/tasks/")))
                .andReturn();

        JsonNode json = objectMapper.readTree(uploadRes.getResponse().getContentAsString());
        String mediaUrl = json.get("url").asText();

        // Unauthenticated media request must fail with 401
        mockMvc.perform(get(mediaUrl))
                .andExpect(status().isUnauthorized());

        // Authenticated media request succeeds with JPEG bytes
        MvcResult mediaRes = mockMvc.perform(get(mediaUrl).cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andReturn();

        byte[] served = mediaRes.getResponse().getContentAsByteArray();
        assertThat(served.length).isGreaterThan(100);
        assertThat(served[0] & 0xFF).isEqualTo(0xFF);
        assertThat(served[1] & 0xFF).isEqualTo(0xD8);
    }

    private Cookie loginAs(Long userId, String pin) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("userId", userId, "pin", pin))))
                .andExpect(status().isOk())
                .andReturn();
        return extractCookie(res, "casahub_token");
    }

    private Cookie extractCookie(MvcResult result, String name) {
        String setCookie = result.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).isNotNull();
        String prefix = name + "=";
        int start = setCookie.indexOf(prefix);
        assertThat(start).isGreaterThanOrEqualTo(0);
        int end = setCookie.indexOf(';', start);
        String val = end > 0 ? setCookie.substring(start + prefix.length(), end) : setCookie.substring(start + prefix.length());
        return new Cookie(name, val);
    }
}
