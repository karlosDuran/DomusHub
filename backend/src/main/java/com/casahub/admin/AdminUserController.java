package com.casahub.admin;

import com.casahub.admin.AdminDtos.*;
import com.casahub.common.BusinessRuleException;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AdminUserController(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping
    public List<AdminUserDto> listAll() {
        return userRepository.findAllByOrderByIdAsc()
                .stream()
                .map(AdminUserDto::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public AdminUserDto create(@Valid @RequestBody CreateUserRequest req) {
        String initials = (req.avatarInitials() != null && !req.avatarInitials().isBlank())
                ? req.avatarInitials().trim().toUpperCase()
                : deriveInitials(req.name());
        String color = (req.avatarColor() != null && !req.avatarColor().isBlank())
                ? req.avatarColor()
                : "#2563EB";
        String email = (req.email() != null && !req.email().isBlank()) ? req.email().trim() : null;

        User user = new User(
                req.name().trim(),
                req.role(),
                passwordEncoder.encode(req.pin()),
                color,
                initials,
                email,
                true
        );
        return AdminUserDto.from(userRepository.save(user));
    }

    @PutMapping("/{id}")
    @Transactional
    public AdminUserDto update(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest req) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Perfil no encontrado."));

        boolean targetActive = req.active() != null ? req.active() : user.isActive();
        boolean wasActiveAdmin = user.getRole() == UserRole.ADMIN && user.isActive();
        boolean willRemainActiveAdmin = req.role() == UserRole.ADMIN && targetActive;

        if (wasActiveAdmin && !willRemainActiveAdmin && userRepository.countByRoleAndActiveTrue(UserRole.ADMIN) <= 1) {
            throw new BusinessRuleException("LAST_ADMIN", "Debe existir al menos un administrador activo en CasaHub.");
        }

        user.setName(req.name().trim());
        user.setRole(req.role());
        if (req.avatarColor() != null && !req.avatarColor().isBlank()) {
            user.setAvatarColor(req.avatarColor());
        }
        if (req.avatarInitials() != null && !req.avatarInitials().isBlank()) {
            user.setAvatarInitials(req.avatarInitials().trim().toUpperCase());
        } else {
            user.setAvatarInitials(deriveInitials(req.name()));
        }
        user.setEmail((req.email() != null && !req.email().isBlank()) ? req.email().trim() : null);
        user.setActive(targetActive);

        if (req.resetPin() != null && !req.resetPin().isBlank()) {
            user.setPinHash(passwordEncoder.encode(req.resetPin()));
            user.setMustChangePin(true);
        }

        return AdminUserDto.from(userRepository.save(user));
    }

    private String deriveInitials(String name) {
        String[] parts = name.trim().split("\\s+");
        if (parts.length >= 2) {
            return ("" + parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        }
        String single = parts[0];
        return single.substring(0, Math.min(2, single.length())).toUpperCase();
    }
}
