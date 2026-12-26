package com.casahub.task;

import com.casahub.security.User;
import com.casahub.security.UserRepository;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class TaskMapper {

    private final UserRepository userRepository;

    public TaskMapper(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public Map<Long, TaskDtos.UserRef> loadUserRefMap() {
        return userRepository.findAllByOrderByIdAsc().stream()
                .collect(Collectors.toMap(
                        User::getId,
                        this::toUserRef,
                        (a, b) -> a,
                        LinkedHashMap::new
                ));
    }

    public TaskDtos.UserRef toUserRef(User user) {
        if (user == null) return null;
        return new TaskDtos.UserRef(
                user.getId(),
                user.getName(),
                user.getAvatarColor(),
                user.getAvatarInitials()
        );
    }

    public TaskDtos.TaskPhotoResponse toPhotoResponse(TaskPhoto photo, Map<Long, TaskDtos.UserRef> users) {
        return new TaskDtos.TaskPhotoResponse(
                photo.getId(),
                photo.getTaskId(),
                photo.getFilePath(),
                "/api/media/" + photo.getFilePath(),
                photo.getUploadedBy() == null ? null : users.get(photo.getUploadedBy()),
                photo.getCaption(),
                photo.getCreatedAt()
        );
    }

    public TaskDtos.TaskAuditResponse toAuditResponse(TaskAuditLog log, Map<Long, TaskDtos.UserRef> users) {
        return new TaskDtos.TaskAuditResponse(
                log.getId(),
                log.getTaskId(),
                log.getUserId() == null ? null : users.get(log.getUserId()),
                log.getAction(),
                log.getOldValue(),
                log.getNewValue(),
                log.getNote(),
                log.getCreatedAt()
        );
    }

    public TaskDtos.TaskResponse toTaskResponse(
            Task task,
            Map<Long, TaskDtos.UserRef> users,
            long photoCount,
            List<TaskDtos.TaskPhotoResponse> photos
    ) {
        return new TaskDtos.TaskResponse(
                task.getId(),
                task.getTemplateId(),
                task.getCycleId(),
                task.getTitle(),
                task.getDescription(),
                task.getPriority(),
                task.getStatus(),
                task.getAssignedTo() == null ? null : users.get(task.getAssignedTo()),
                task.getDelegatedFrom() == null ? null : users.get(task.getDelegatedFrom()),
                task.getDelegatedReason(),
                task.isRequirePhoto(),
                task.getDueDate(),
                task.isArchived(),
                task.getCompletedAt(),
                task.getCompletedBy() == null ? null : users.get(task.getCompletedBy()),
                task.getCreatedBy() == null ? null : users.get(task.getCreatedBy()),
                task.getCreatedAt(),
                task.getUpdatedAt(),
                photoCount,
                photos == null ? List.of() : photos
        );
    }

    public TaskDtos.TaskTemplateResponse toTemplateResponse(TaskTemplate t, Map<Long, TaskDtos.UserRef> users) {
        TaskDtos.UserRef fixedUser = t.getFixedUserId() == null ? null : users.get(t.getFixedUserId());
        List<TaskDtos.UserRef> rotationUsers = t.getRotationUserIds().stream()
                .map(users::get)
                .filter(Objects::nonNull)
                .toList();

        TaskDtos.UserRef nextUser = null;
        if (t.getAssignmentMode() == AssignmentMode.FIXED) {
            nextUser = fixedUser;
        } else if (!t.getRotationUserIds().isEmpty()) {
            int idx = Math.floorMod(t.getRotationCursor(), t.getRotationUserIds().size());
            nextUser = users.get(t.getRotationUserIds().get(idx));
        }

        return new TaskDtos.TaskTemplateResponse(
                t.getId(),
                t.getTitle(),
                t.getDescription(),
                t.getPriority(),
                t.getRecurrence(),
                t.getAssignmentMode(),
                fixedUser,
                rotationUsers,
                t.getRotationCursor(),
                nextUser,
                t.isRequirePhoto(),
                t.isActive(),
                t.getCreatedAt(),
                t.getUpdatedAt()
        );
    }

    public TaskDtos.TaskCycleResponse toCycleResponse(TaskCycle c, Integer liveTotal, Integer liveCompleted) {
        int total = liveTotal != null ? liveTotal : c.getTotalTasks();
        int completed = liveCompleted != null ? liveCompleted : c.getCompletedTasks();
        Integer rate = total == 0 ? null : (int) Math.round((completed * 100.0) / total);
        return new TaskDtos.TaskCycleResponse(
                c.getId(),
                c.getRecurrenceType(),
                c.getLabel(),
                c.getStartedAt(),
                c.getCutoffAt(),
                c.getClosedAt(),
                total,
                completed,
                rate,
                c.getClosedAt() == null
        );
    }
}
