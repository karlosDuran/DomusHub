package com.casahub.task;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "task_templates")
public class TaskTemplate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 180)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TaskPriority priority = TaskPriority.MEDIUM;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TaskRecurrence recurrence = TaskRecurrence.WEEKLY;

    @Enumerated(EnumType.STRING)
    @Column(name = "assignment_mode", nullable = false, length = 16)
    private AssignmentMode assignmentMode = AssignmentMode.FIXED;

    @Column(name = "fixed_user_id")
    private Long fixedUserId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "rotation_user_ids", columnDefinition = "jsonb", nullable = false)
    private List<Long> rotationUserIds = new ArrayList<>();

    @Column(name = "rotation_cursor", nullable = false)
    private int rotationCursor = 0;

    @Column(name = "require_photo", nullable = false)
    private boolean requirePhoto = false;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public TaskPriority getPriority() { return priority; }
    public void setPriority(TaskPriority priority) { this.priority = priority; }
    public TaskRecurrence getRecurrence() { return recurrence; }
    public void setRecurrence(TaskRecurrence recurrence) { this.recurrence = recurrence; }
    public AssignmentMode getAssignmentMode() { return assignmentMode; }
    public void setAssignmentMode(AssignmentMode assignmentMode) { this.assignmentMode = assignmentMode; }
    public Long getFixedUserId() { return fixedUserId; }
    public void setFixedUserId(Long fixedUserId) { this.fixedUserId = fixedUserId; }
    public List<Long> getRotationUserIds() { return rotationUserIds; }
    public void setRotationUserIds(List<Long> rotationUserIds) {
        this.rotationUserIds = rotationUserIds == null ? new ArrayList<>() : new ArrayList<>(rotationUserIds);
    }
    public int getRotationCursor() { return rotationCursor; }
    public void setRotationCursor(int rotationCursor) { this.rotationCursor = rotationCursor; }
    public boolean isRequirePhoto() { return requirePhoto; }
    public void setRequirePhoto(boolean requirePhoto) { this.requirePhoto = requirePhoto; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Long getCreatedBy() { return createdBy; }
    public void setCreatedBy(Long createdBy) { this.createdBy = createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
