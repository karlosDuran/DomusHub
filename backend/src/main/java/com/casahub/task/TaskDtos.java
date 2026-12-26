package com.casahub.task;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class TaskDtos {
    private TaskDtos() {}

    public record UserRef(
            Long id,
            String name,
            String avatarColor,
            String avatarInitials
    ) {}

    public record TaskPhotoResponse(
            Long id,
            Long taskId,
            String filePath,
            String url,
            UserRef uploadedBy,
            String caption,
            OffsetDateTime createdAt
    ) {}

    public record TaskAuditResponse(
            Long id,
            Long taskId,
            UserRef actor,
            TaskAuditAction action,
            JsonNode oldValue,
            JsonNode newValue,
            String note,
            OffsetDateTime createdAt
    ) {}

    public record TaskResponse(
            Long id,
            Long templateId,
            Long cycleId,
            String title,
            String description,
            TaskPriority priority,
            TaskStatus status,
            UserRef assignee,
            UserRef delegatedFrom,
            String delegatedReason,
            boolean requirePhoto,
            LocalDate dueDate,
            boolean archived,
            OffsetDateTime completedAt,
            UserRef completedBy,
            UserRef createdBy,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt,
            long photoCount,
            List<TaskPhotoResponse> photos
    ) {}

    public record TaskDetailResponse(
            TaskResponse task,
            List<TaskPhotoResponse> photos,
            List<TaskAuditResponse> auditLogs
    ) {}

    public record CreateTaskRequest(
            @NotBlank(message = "El título es obligatorio.")
            @Size(max = 180)
            String title,
            @Size(max = 2000)
            String description,
            TaskPriority priority,
            Long assignedTo,
            Boolean requirePhoto,
            LocalDate dueDate
    ) {}

    public record UpdateTaskRequest(
            @NotBlank(message = "El título es obligatorio.")
            @Size(max = 180)
            String title,
            @Size(max = 2000)
            String description,
            TaskPriority priority,
            Long assignedTo,
            Boolean requirePhoto,
            LocalDate dueDate
    ) {}

    public record UpdateTaskStatusRequest(
            @NotNull(message = "El estado es obligatorio.")
            TaskStatus status
    ) {}

    public record DelegateTaskRequest(
            @NotNull(message = "Selecciona a quién delegar la tarea.")
            Long toUserId,
            @Size(max = 280)
            String reason
    ) {}

    public record TaskTemplateResponse(
            Long id,
            String title,
            String description,
            TaskPriority priority,
            TaskRecurrence recurrence,
            AssignmentMode assignmentMode,
            UserRef fixedUser,
            List<UserRef> rotationUsers,
            int rotationCursor,
            UserRef nextAssignedUser,
            boolean requirePhoto,
            boolean active,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt
    ) {}

    public record SaveTemplateRequest(
            @NotBlank(message = "El título es obligatorio.")
            @Size(max = 180)
            String title,
            @Size(max = 2000)
            String description,
            @NotNull
            TaskPriority priority,
            @NotNull
            TaskRecurrence recurrence,
            @NotNull
            AssignmentMode assignmentMode,
            Long fixedUserId,
            List<Long> rotationUserIds,
            Boolean requirePhoto,
            Boolean active,
            Boolean spawnNow
    ) {}

    public record TaskCycleResponse(
            Long id,
            TaskRecurrence recurrenceType,
            String label,
            OffsetDateTime startedAt,
            OffsetDateTime cutoffAt,
            OffsetDateTime closedAt,
            int totalTasks,
            int completedTasks,
            Integer completionRate,
            boolean open
    ) {}

    public record CutoffInfoResponse(
            TaskCycleResponse activeCycle,
            OffsetDateTime nextCutoffAt,
            String weeklyCutoffDay,
            String weeklyCutoffTime,
            int activeTaskCount,
            int pendingTaskCount
    ) {}

    public record CutoffResultResponse(
            TaskCycleResponse closedCycle,
            TaskCycleResponse newCycle,
            int archivedTasks,
            int spawnedTasks
    ) {}

    public record UserComplianceRow(
            UserRef user,
            int assigned,
            int completed,
            int pending,
            int delegatedOut,
            int delegatedIn,
            Integer compliancePercent
    ) {}

    public record ComplianceReportResponse(
            TaskCycleResponse cycle,
            int totalTasks,
            int completedTasks,
            Integer overallPercent,
            List<UserComplianceRow> users
    ) {}
}
