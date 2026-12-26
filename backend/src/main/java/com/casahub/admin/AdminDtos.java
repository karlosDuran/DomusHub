package com.casahub.admin;

import com.casahub.security.User;
import com.casahub.security.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;

public final class AdminDtos {

    private AdminDtos() {}

    public record AdminUserDto(
            Long id,
            String name,
            UserRole role,
            String avatarColor,
            String avatarInitials,
            String email,
            boolean mustChangePin,
            boolean active,
            OffsetDateTime createdAt
    ) {
        public static AdminUserDto from(User u) {
            return new AdminUserDto(
                    u.getId(),
                    u.getName(),
                    u.getRole(),
                    u.getAvatarColor(),
                    u.getAvatarInitials(),
                    u.getEmail(),
                    u.isMustChangePin(),
                    u.isActive(),
                    u.getCreatedAt()
            );
        }
    }

    public record CreateUserRequest(
            @NotBlank(message = "El nombre es obligatorio.")
            @Size(max = 100)
            String name,
            @NotNull(message = "Selecciona un rol.")
            UserRole role,
            @NotBlank(message = "Asigna un PIN inicial de 4 dígitos.")
            @Pattern(regexp = "^\\d{4}$", message = "El PIN debe tener exactamente 4 dígitos.")
            String pin,
            @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "Color hexadecimal inválido (ej. #2563EB).")
            String avatarColor,
            @Size(min = 1, max = 4, message = "Las iniciales deben tener entre 1 y 4 caracteres.")
            String avatarInitials,
            @Email(message = "Correo electrónico inválido.")
            @Size(max = 150)
            String email
    ) {}

    public record UpdateUserRequest(
            @NotBlank(message = "El nombre es obligatorio.")
            @Size(max = 100)
            String name,
            @NotNull(message = "Selecciona un rol.")
            UserRole role,
            @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "Color hexadecimal inválido.")
            String avatarColor,
            @Size(min = 1, max = 4, message = "Las iniciales deben tener entre 1 y 4 caracteres.")
            String avatarInitials,
            @Email(message = "Correo electrónico inválido.")
            @Size(max = 150)
            String email,
            Boolean active,
            @Pattern(regexp = "^\\d{4}$", message = "El PIN de restablecimiento debe tener 4 dígitos.")
            String resetPin
    ) {}
}
