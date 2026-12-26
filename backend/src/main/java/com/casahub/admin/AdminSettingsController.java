package com.casahub.admin;

import com.casahub.common.AppSettingService;
import com.casahub.security.UserPrincipal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/settings")
@PreAuthorize("hasRole('ADMIN')")
public class AdminSettingsController {

    private final AppSettingService settingService;

    public AdminSettingsController(AppSettingService settingService) {
        this.settingService = settingService;
    }

    @GetMapping
    public Map<String, Object> getSettings() {
        return settingService.getAllAsMap();
    }

    @PutMapping
    public Map<String, Object> updateSettings(@AuthenticationPrincipal UserPrincipal principal,
                                              @RequestBody Map<String, Object> updates) {
        return settingService.updateSettings(updates, principal.getId());
    }
}
