package com.casahub.common;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class AppSettingService {

    private final AppSettingRepository repository;
    private final ObjectMapper objectMapper;

    public AppSettingService(AppSettingRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAllAsMap() {
        Map<String, Object> result = new LinkedHashMap<>();
        repository.findAll().stream()
                .sorted((a, b) -> a.getSettingKey().compareTo(b.getSettingKey()))
                .forEach(s -> result.put(s.getSettingKey(), objectMapper.convertValue(s.getSettingValue(), Object.class)));
        return result;
    }

    @Transactional(readOnly = true)
    public String getString(String key, String defaultValue) {
        return repository.findById(key)
                .map(AppSetting::getSettingValue)
                .filter(n -> n != null && !n.isNull())
                .map(JsonNode::asText)
                .orElse(defaultValue);
    }

    @Transactional(readOnly = true)
    public int getInt(String key, int defaultValue) {
        return repository.findById(key)
                .map(AppSetting::getSettingValue)
                .filter(n -> n != null && n.isNumber())
                .map(JsonNode::asInt)
                .orElse(defaultValue);
    }

    @Transactional(readOnly = true)
    public double getDouble(String key, double defaultValue) {
        return repository.findById(key)
                .map(AppSetting::getSettingValue)
                .filter(n -> n != null && n.isNumber())
                .map(JsonNode::asDouble)
                .orElse(defaultValue);
    }

    @Transactional
    public void putIfAbsent(String key, Object value) {
        if (!repository.existsById(key)) {
            JsonNode node = objectMapper.valueToTree(value);
            repository.save(new AppSetting(key, node, null));
        }
    }

    @Transactional
    public Map<String, Object> updateSettings(Map<String, Object> updates, Long actorUserId) {
        OffsetDateTime now = OffsetDateTime.now();
        for (Map.Entry<String, Object> entry : updates.entrySet()) {
            String key = entry.getKey();
            if (key == null || !key.matches("^[a-z0-9_]{2,80}$")) {
                throw new BusinessRuleException("INVALID_SETTING_KEY", "Clave de configuración inválida: " + key);
            }
            JsonNode node = objectMapper.valueToTree(entry.getValue());
            AppSetting setting = repository.findById(key)
                    .orElseGet(() -> new AppSetting(key, node, actorUserId));
            setting.setSettingValue(node);
            setting.setUpdatedAt(now);
            setting.setUpdatedBy(actorUserId);
            repository.save(setting);
        }
        return getAllAsMap();
    }
}
