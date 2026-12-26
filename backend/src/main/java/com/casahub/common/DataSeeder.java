package com.casahub.common;

import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final UserRepository userRepository;
    private final AppSettingService settingService;
    private final PasswordEncoder passwordEncoder;

    public DataSeeder(UserRepository userRepository,
                      AppSettingService settingService,
                      PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.settingService = settingService;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedUsers();
        seedDefaultSettings();
    }

    private void seedUsers() {
        if (userRepository.count() > 0) {
            return;
        }
        log.info("Inicializando los 7 perfiles familiares de CasaHub (Admin PIN temporal: 0000, Miembros: 1234)");
        String adminPin = passwordEncoder.encode("0000");
        String memberPin = passwordEncoder.encode("1234");

        List<User> initialUsers = List.of(
                new User("Admin", UserRole.ADMIN, adminPin, "#52525b", "AD", null, true),
                new User("Integrante 2", UserRole.MEMBER, memberPin, "#3d6b59", "I2", null, true),
                new User("Integrante 3", UserRole.MEMBER, memberPin, "#3b5978", "I3", null, true),
                new User("Integrante 4", UserRole.MEMBER, memberPin, "#9a5b3c", "I4", null, true),
                new User("Integrante 5", UserRole.MEMBER, memberPin, "#8b6f3d", "I5", null, true),
                new User("Integrante 6", UserRole.MEMBER, memberPin, "#7c4d63", "I6", null, true),
                new User("Integrante 7", UserRole.MEMBER, memberPin, "#2f6a6b", "I7", null, true)
        );
        userRepository.saveAll(initialUsers);
    }

    private void seedDefaultSettings() {
        settingService.putIfAbsent("app_name", "CasaHub");
        settingService.putIfAbsent("weekly_cutoff_day", "MONDAY");
        settingService.putIfAbsent("weekly_cutoff_time", "08:05");
        settingService.putIfAbsent("ai_vision_model", "gemma-4-12b");
        settingService.putIfAbsent("ai_agent_model", "qwen3.5-9b");
        settingService.putIfAbsent("ai_keep_alive", "5m");
        settingService.putIfAbsent("ai_vision_timeout_sec", 120);
        settingService.putIfAbsent("ai_vision_temperature", 0.1);
        settingService.putIfAbsent("cfe_dac_monthly_limit_kwh", 1000);
        settingService.putIfAbsent("sleep_start", "22:00");
        settingService.putIfAbsent("sleep_end", "08:00");
        settingService.putIfAbsent("task_photo_retention_days", 0);
    }
}
