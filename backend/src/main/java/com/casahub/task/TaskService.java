package com.casahub.task;

import com.casahub.CasaHubApplication;
import com.casahub.common.BusinessRuleException;
import com.casahub.common.ImageStorageService;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
public class TaskService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);

    private final TaskRepository taskRepository;
    private final TaskPhotoRepository photoRepository;
    private final TaskCycleService cycleService;
    private final TaskAuditService auditService;
    private final ImageStorageService imageStorageService;
    private final UserRepository userRepository;
    private final TaskMapper mapper;

    public TaskService(
            TaskRepository taskRepository,
            TaskPhotoRepository photoRepository,
            TaskCycleService cycleService,
            TaskAuditService auditService,
            ImageStorageService imageStorageService,
            UserRepository userRepository,
            TaskMapper mapper
    ) {
        this.taskRepository = taskRepository;
        this.photoRepository = photoRepository;
        this.cycleService = cycleService;
        this.auditService = auditService;
        this.imageStorageService = imageStorageService;
        this.userRepository = userRepository;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.TaskResponse> listActiveTasks(Long assignedToFilter) {
        List<Task> tasks = assignedToFilter == null
                ? taskRepository.findByArchivedFalseOrderByCreatedAtDesc()
                : taskRepository.findByArchivedFalseAndAssignedToOrderByCreatedAtDesc(assignedToFilter);

        return enrichTaskList(tasks, false);
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.TaskResponse> listCycleTasks(Long cycleId) {
        List<Task> tasks = taskRepository.findByCycleIdOrderByStatusAscCreatedAtDesc(cycleId);
        return enrichTaskList(tasks, true);
    }

    @Transactional(readOnly = true)
    public TaskDtos.TaskDetailResponse getDetail(Long taskId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NoSuchElementException("Tarea no encontrada."));
        Map<Long, TaskDtos.UserRef> users = mapper.loadUserRefMap();

        List<TaskDtos.TaskPhotoResponse> photos = photoRepository.findByTaskIdOrderByCreatedAtDesc(taskId)
                .stream()
                .map(p -> mapper.toPhotoResponse(p, users))
                .toList();

        List<TaskDtos.TaskAuditResponse> logs = auditService.listForTask(taskId)
                .stream()
                .map(l -> mapper.toAuditResponse(l, users))
                .toList();

        TaskDtos.TaskResponse resp = mapper.toTaskResponse(task, users, photos.size(), photos);
        return new TaskDtos.TaskDetailResponse(resp, photos, logs);
    }

    @Transactional
    public TaskDtos.TaskResponse createTask(TaskDtos.CreateTaskRequest req, Long actorUserId) {
        if (req.assignedTo() != null) {
            validateActiveUser(req.assignedTo());
        }
        TaskCycle activeCycle = cycleService.ensureOpenCycle(TaskRecurrence.WEEKLY);
        OffsetDateTime now = OffsetDateTime.now(MERIDA_ZONE);

        Task task = new Task();
        task.setCycleId(activeCycle.getId());
        task.setTitle(req.title().trim());
        task.setDescription(trimToNull(req.description()));
        task.setPriority(req.priority() == null ? TaskPriority.MEDIUM : req.priority());
        task.setStatus(TaskStatus.TODO);
        task.setAssignedTo(req.assignedTo() != null ? req.assignedTo() : actorUserId);
        task.setRequirePhoto(Boolean.TRUE.equals(req.requirePhoto()));
        task.setDueDate(req.dueDate());
        task.setArchived(false);
        task.setCreatedBy(actorUserId);
        task.setUpdatedAt(now);

        Task saved = taskRepository.save(task);

        Map<String, Object> newVal = new LinkedHashMap<>();
        newVal.put("title", saved.getTitle());
        newVal.put("priority", saved.getPriority().name());
        newVal.put("status", saved.getStatus().name());
        newVal.put("assignedTo", saved.getAssignedTo());
        newVal.put("requirePhoto", saved.isRequirePhoto());

        auditService.record(saved.getId(), actorUserId, TaskAuditAction.CREATED, null, newVal, "Tarea creada");
        return toSingleResponse(saved);
    }

    @Transactional
    public TaskDtos.TaskResponse updateTask(Long taskId, TaskDtos.UpdateTaskRequest req, Long actorUserId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NoSuchElementException("Tarea no encontrada."));
        ensureNotArchived(task);

        if (req.assignedTo() != null) {
            validateActiveUser(req.assignedTo());
        }

        Map<String, Object> oldVal = snapshotEditable(task);
        Long prevAssignee = task.getAssignedTo();

        task.setTitle(req.title().trim());
        task.setDescription(trimToNull(req.description()));
        if (req.priority() != null) {
            task.setPriority(req.priority());
        }
        if (req.requirePhoto() != null) {
            task.setRequirePhoto(req.requirePhoto());
        }
        task.setDueDate(req.dueDate());
        task.setAssignedTo(req.assignedTo());
        task.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));

        Task saved = taskRepository.save(task);
        Map<String, Object> newVal = snapshotEditable(saved);

        auditService.record(saved.getId(), actorUserId, TaskAuditAction.EDITED, oldVal, newVal, "Tarea editada");

        if (!Objects.equals(prevAssignee, saved.getAssignedTo())) {
            auditService.record(
                    saved.getId(),
                    actorUserId,
                    TaskAuditAction.REASSIGNED,
                    Map.of("assignedTo", prevAssignee == null ? "none" : prevAssignee),
                    Map.of("assignedTo", saved.getAssignedTo() == null ? "none" : saved.getAssignedTo()),
                    "Reasignación manual"
            );
        }

        return toSingleResponse(saved);
    }

    @Transactional
    public TaskDtos.TaskResponse updateStatus(Long taskId, TaskStatus newStatus, Long actorUserId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NoSuchElementException("Tarea no encontrada."));
        ensureNotArchived(task);

        if (newStatus == TaskStatus.DONE && task.isRequirePhoto() && photoRepository.countByTaskId(taskId) == 0) {
            throw new BusinessRuleException(
                    "PHOTO_REQUIRED",
                    "Esta tarea exige subir al menos una foto de evidencia antes de completarla."
            );
        }

        TaskStatus prev = task.getStatus();
        if (prev == newStatus) {
            return toSingleResponse(task);
        }

        OffsetDateTime now = OffsetDateTime.now(MERIDA_ZONE);
        task.setStatus(newStatus);
        if (newStatus == TaskStatus.DONE) {
            task.setCompletedAt(now);
            task.setCompletedBy(actorUserId);
        } else {
            task.setCompletedAt(null);
            task.setCompletedBy(null);
        }
        task.setUpdatedAt(now);
        Task saved = taskRepository.save(task);

        auditService.record(
                saved.getId(),
                actorUserId,
                TaskAuditAction.STATUS_CHANGED,
                Map.of("status", prev.name()),
                Map.of("status", newStatus.name()),
                "Estado cambiado de " + prev.name() + " a " + newStatus.name()
        );

        return toSingleResponse(saved);
    }

    @Transactional
    public TaskDtos.TaskDetailResponse addPhoto(
            Long taskId,
            MultipartFile file,
            String caption,
            boolean completeTask,
            Long actorUserId
    ) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NoSuchElementException("Tarea no encontrada."));
        ensureNotArchived(task);

        ImageStorageService.StoredImage stored = imageStorageService.store(file, "tasks");
        TaskPhoto photo = new TaskPhoto(taskId, stored.relativePath(), actorUserId, trimToNull(caption));
        TaskPhoto savedPhoto = photoRepository.save(photo);

        Map<String, Object> photoInfo = new LinkedHashMap<>();
        photoInfo.put("photoId", savedPhoto.getId());
        photoInfo.put("filePath", savedPhoto.getFilePath());
        if (savedPhoto.getCaption() != null) {
            photoInfo.put("caption", savedPhoto.getCaption());
        }
        auditService.record(taskId, actorUserId, TaskAuditAction.PHOTO_ADDED, null, photoInfo, "Evidencia fotográfica agregada");

        if (completeTask && task.getStatus() != TaskStatus.DONE) {
            updateStatus(taskId, TaskStatus.DONE, actorUserId);
        } else {
            task.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
            taskRepository.save(task);
        }

        return getDetail(taskId);
    }

    @Transactional
    public TaskDtos.TaskResponse delegateTask(Long taskId, TaskDtos.DelegateTaskRequest req, Long actorUserId) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NoSuchElementException("Tarea no encontrada."));
        ensureNotArchived(task);

        if (task.getStatus() == TaskStatus.DONE) {
            throw new BusinessRuleException("TASK_ALREADY_DONE", "No se puede delegar una tarea ya completada.");
        }

        User target = validateActiveUser(req.toUserId());
        Long previousAssignee = task.getAssignedTo();
        if (Objects.equals(previousAssignee, target.getId())) {
            throw new BusinessRuleException("SAME_ASSIGNEE", "La tarea ya está asignada a " + target.getName() + ".");
        }

        Long fromUserId = previousAssignee != null ? previousAssignee : actorUserId;
        String cleanReason = trimToNull(req.reason());

        // IMPORTANT: Delegation modifies ONLY this task instance, never the template or rotation cursor.
        task.setDelegatedFrom(fromUserId);
        task.setAssignedTo(target.getId());
        task.setDelegatedReason(cleanReason);
        task.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        Task saved = taskRepository.save(task);

        Map<String, Object> oldVal = new LinkedHashMap<>();
        oldVal.put("assignedTo", previousAssignee);

        Map<String, Object> newVal = new LinkedHashMap<>();
        newVal.put("assignedTo", target.getId());
        newVal.put("delegatedFrom", fromUserId);
        if (cleanReason != null) {
            newVal.put("reason", cleanReason);
        }

        auditService.record(
                saved.getId(),
                actorUserId,
                TaskAuditAction.DELEGATED,
                oldVal,
                newVal,
                cleanReason != null ? "Delegada a " + target.getName() + ": " + cleanReason : "Delegada a " + target.getName()
        );

        return toSingleResponse(saved);
    }

    @Transactional
    public void deleteTask(Long taskId, Long actorUserId, boolean isAdmin) {
        Task task = taskRepository.findById(taskId)
                .orElseThrow(() -> new NoSuchElementException("Tarea no encontrada."));
        ensureNotArchived(task);

        if (!isAdmin && !Objects.equals(task.getCreatedBy(), actorUserId)) {
            throw new BusinessRuleException(
                    "DELETE_FORBIDDEN",
                    "Solo el creador o un administrador puede eliminar esta tarea.",
                    HttpStatus.FORBIDDEN
            );
        }
        taskRepository.delete(task);
    }

    private List<TaskDtos.TaskResponse> enrichTaskList(List<Task> tasks, boolean includePhotos) {
        if (tasks.isEmpty()) {
            return List.of();
        }
        Map<Long, TaskDtos.UserRef> users = mapper.loadUserRefMap();
        List<Long> ids = tasks.stream().map(Task::getId).toList();

        Map<Long, Long> countMap = new HashMap<>();
        for (Object[] row : photoRepository.countGroupedByTaskId(ids)) {
            countMap.put((Long) row[0], ((Number) row[1]).longValue());
        }

        Map<Long, List<TaskDtos.TaskPhotoResponse>> photosMap = new HashMap<>();
        if (includePhotos) {
            for (TaskPhoto p : photoRepository.findByTaskIdInOrderByCreatedAtDesc(ids)) {
                photosMap.computeIfAbsent(p.getTaskId(), k -> new ArrayList<>())
                        .add(mapper.toPhotoResponse(p, users));
            }
        }

        return tasks.stream()
                .sorted(Comparator
                        .comparingInt((Task t) -> priorityRank(t.getPriority()))
                        .thenComparing(Task::getCreatedAt, Comparator.reverseOrder()))
                .map(t -> mapper.toTaskResponse(
                        t,
                        users,
                        countMap.getOrDefault(t.getId(), 0L),
                        includePhotos ? photosMap.getOrDefault(t.getId(), List.of()) : List.of()
                ))
                .toList();
    }

    private TaskDtos.TaskResponse toSingleResponse(Task task) {
        Map<Long, TaskDtos.UserRef> users = mapper.loadUserRefMap();
        long photoCount = photoRepository.countByTaskId(task.getId());
        return mapper.toTaskResponse(task, users, photoCount, List.of());
    }

    private void ensureNotArchived(Task task) {
        if (task.isArchived()) {
            throw new BusinessRuleException("TASK_ARCHIVED", "Las tareas archivadas de ciclos cerrados son de solo lectura.");
        }
    }

    private User validateActiveUser(Long userId) {
        User u = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessRuleException("USER_NOT_FOUND", "Integrante no encontrado."));
        if (!u.isActive()) {
            throw new BusinessRuleException("USER_INACTIVE", "El integrante seleccionado está inactivo.");
        }
        return u;
    }

    private Map<String, Object> snapshotEditable(Task t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", t.getTitle());
        m.put("description", t.getDescription());
        m.put("priority", t.getPriority().name());
        m.put("assignedTo", t.getAssignedTo());
        m.put("requirePhoto", t.isRequirePhoto());
        m.put("dueDate", t.getDueDate() == null ? null : t.getDueDate().toString());
        return m;
    }

    private int priorityRank(TaskPriority p) {
        return switch (p) {
            case HIGH -> 0;
            case MEDIUM -> 1;
            case LOW -> 2;
        };
    }

    private String trimToNull(String val) {
        if (val == null) return null;
        String t = val.trim();
        return t.isEmpty() ? null : t;
    }
}
