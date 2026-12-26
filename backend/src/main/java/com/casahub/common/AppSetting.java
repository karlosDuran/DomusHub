package com.casahub.common;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;

@Entity
@Table(name = "app_settings")
public class AppSetting {

    @Id
    @Column(name = "setting_key", length = 100)
    private String settingKey;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "setting_value", columnDefinition = "jsonb", nullable = false)
    private JsonNode settingValue;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    @Column(name = "updated_by")
    private Long updatedBy;

    public AppSetting() {}

    public AppSetting(String settingKey, JsonNode settingValue, Long updatedBy) {
        this.settingKey = settingKey;
        this.settingValue = settingValue;
        this.updatedAt = OffsetDateTime.now();
        this.updatedBy = updatedBy;
    }

    public String getSettingKey() { return settingKey; }
    public JsonNode getSettingValue() { return settingValue; }
    public void setSettingValue(JsonNode settingValue) { this.settingValue = settingValue; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
    public Long getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(Long updatedBy) { this.updatedBy = updatedBy; }
}
