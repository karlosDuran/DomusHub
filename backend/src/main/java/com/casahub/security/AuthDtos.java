package com.casahub.security;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public final class AuthDtos {

    private AuthDtos() {}

    public record ProfileDto(
            Long id,
            String name,
            UserRole role,
            String avatarColor,
            String avatarInitials,
            boolean mustChangePin
    ) {
        public static ProfileDto from(User u) {
            return new ProfileDto(
                    u.getId(),
                    u.getName(),
                    u.getRole(),
                    u.getAvatarColor(),
                    u.getAvatarInitials(),
                    u.isMustChangePin()
            );
        }
    }

    public record UserMeDto(
            Long id,
            String name,
            UserRole role,
            String avatarColor,
            String avatarInitials,
            String email,
            boolean mustChangePin,
            String appName,
            String sleepStart,
            String sleepEnd
    ) {}

    public record LoginRequest(
            @NotNull(message = "Selecciona un perfil.")
            Long userId,
            @NotBlank(message = "Ingresa tu PIN de 4 dígitos.")
            @Pattern(regexp = "^\\d{4}$", message = "El PIN debe tener exactamente 4 dígitos.")
            String pin
    ) {}

    public record ChangePinRequest(
            @NotBlank(message = "Ingresa tu PIN actual.")
            @Pattern(regexp = "^\\d{4}$", message = "El PIN actual debe tener 4 dígitos.")
            String currentPin,
            @NotBlank(message = "Ingresa tu nuevo PIN de 4 dígitos.")
            @Pattern(regexp = "^\\d{4}$", message = "El nuevo PIN debe tener exactamente 4 dígitos.")
            String newPin
    ) {}
}
