package com.casahub.security;

import com.casahub.common.AppSettingService;
import com.casahub.common.BusinessRuleException;
import com.casahub.config.CasaHubProperties;
import com.casahub.security.AuthDtos.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final PinRateLimiter pinRateLimiter;
    private final AppSettingService settingService;
    private final CasaHubProperties properties;

    public AuthController(UserRepository userRepository,
                          PasswordEncoder passwordEncoder,
                          JwtService jwtService,
                          PinRateLimiter pinRateLimiter,
                          AppSettingService settingService,
                          CasaHubProperties properties) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.pinRateLimiter = pinRateLimiter;
        this.settingService = settingService;
        this.properties = properties;
    }

    @GetMapping("/profiles")
    public List<ProfileDto> listProfiles() {
        return userRepository.findByActiveTrueOrderByIdAsc()
                .stream()
                .map(ProfileDto::from)
                .toList();
    }

    @PostMapping("/login")
    public UserMeDto login(@Valid @RequestBody LoginRequest req,
                           HttpServletRequest request,
                           HttpServletResponse response) {
        String clientIp = resolveClientIp(request);
        pinRateLimiter.checkAllowed(req.userId(), clientIp);

        User user = userRepository.findById(req.userId())
                .filter(User::isActive)
                .orElseThrow(() -> {
                    pinRateLimiter.recordFailure(req.userId(), clientIp);
                    return new BusinessRuleException("INVALID_CREDENTIALS", "PIN incorrecto.", HttpStatus.UNAUTHORIZED);
                });

        if (!passwordEncoder.matches(req.pin(), user.getPinHash())) {
            pinRateLimiter.recordFailure(req.userId(), clientIp);
            throw new BusinessRuleException("INVALID_CREDENTIALS", "PIN incorrecto.", HttpStatus.UNAUTHORIZED);
        }

        pinRateLimiter.recordSuccess(req.userId(), clientIp);
        String token = jwtService.generateToken(user);
        boolean secure = properties.jwt().secureCookie() || request.isSecure();
        ResponseCookie cookie = ResponseCookie.from(properties.jwt().cookieName(), token)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path("/")
                .maxAge(Duration.ofDays(properties.jwt().expirationDays()))
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());

        return toMeDto(user);
    }

    @PostMapping("/logout")
    public Map<String, String> logout(HttpServletRequest request, HttpServletResponse response) {
        boolean secure = properties.jwt().secureCookie() || request.isSecure();
        ResponseCookie cookie = ResponseCookie.from(properties.jwt().cookieName(), "")
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path("/")
                .maxAge(0)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        return Map.of("status", "logged_out");
    }

    @GetMapping("/me")
    public UserMeDto me(@AuthenticationPrincipal UserPrincipal principal) {
        User user = userRepository.findById(principal.getId())
                .filter(User::isActive)
                .orElseThrow(() -> new BusinessRuleException("UNAUTHORIZED", "Sesión inválida.", HttpStatus.UNAUTHORIZED));
        return toMeDto(user);
    }

    @PostMapping("/change-pin")
    @Transactional
    public UserMeDto changePin(@AuthenticationPrincipal UserPrincipal principal,
                               @Valid @RequestBody ChangePinRequest req) {
        User user = userRepository.findById(principal.getId())
                .filter(User::isActive)
                .orElseThrow(() -> new BusinessRuleException("UNAUTHORIZED", "Usuario no encontrado.", HttpStatus.UNAUTHORIZED));

        if (!passwordEncoder.matches(req.currentPin(), user.getPinHash())) {
            throw new BusinessRuleException("INVALID_CURRENT_PIN", "El PIN actual no coincide.");
        }
        if (req.currentPin().equals(req.newPin())) {
            throw new BusinessRuleException("SAME_PIN", "El nuevo PIN debe ser diferente al actual.");
        }

        user.setPinHash(passwordEncoder.encode(req.newPin()));
        user.setMustChangePin(false);
        userRepository.save(user);
        return toMeDto(user);
    }

    private UserMeDto toMeDto(User user) {
        return new UserMeDto(
                user.getId(),
                user.getName(),
                user.getRole(),
                user.getAvatarColor(),
                user.getAvatarInitials(),
                user.getEmail(),
                user.isMustChangePin(),
                settingService.getString("app_name", "CasaHub"),
                settingService.getString("sleep_start", "22:00"),
                settingService.getString("sleep_end", "08:00")
        );
    }

    private String resolveClientIp(HttpServletRequest request) {
        String cfIp = request.getHeader("CF-Connecting-IP");
        if (cfIp != null && !cfIp.isBlank()) {
            return cfIp.trim();
        }
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
