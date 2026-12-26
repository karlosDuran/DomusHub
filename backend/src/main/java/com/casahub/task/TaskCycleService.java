package com.casahub.task;

import com.casahub.CasaHubApplication;
import com.casahub.common.AppSettingService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

@Service
public class TaskCycleService {

    private static final Logger log = LoggerFactory.getLogger(TaskCycleService.class);
    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);
    private static final String[] MONTHS_ES = {
            "Ene", "Feb", "Mar", "Abr", "May", "Jun",
            "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
    };
    private static final String[] FULL_MONTHS_ES = {
            "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
            "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    };

    private final TaskCycleRepository cycleRepository;
    private final TaskRepository taskRepository;
    private final TaskTemplateRepository templateRepository;
    private final TaskAuditService auditService;
    private final AppSettingService settingService;
    private final TaskMapper mapper;

    public TaskCycleService(
            TaskCycleRepository cycleRepository,
            TaskRepository taskRepository,
            TaskTemplateRepository templateRepository,
            TaskAuditService auditService,
            AppSettingService settingService,
            TaskMapper mapper
    ) {
        this.cycleRepository = cycleRepository;
        this.taskRepository = taskRepository;
        this.templateRepository = templateRepository;
        this.auditService = auditService;
        this.settingService = settingService;
        this.mapper = mapper;
    }

    @Transactional
    public TaskCycle ensureOpenCycle(TaskRecurrence recurrence) {
        return cycleRepository.findFirstByRecurrenceTypeAndClosedAtIsNullOrderByStartedAtDesc(recurrence)
                .orElseGet(() -> createNewOpenCycle(recurrence, ZonedDateTime.now(MERIDA_ZONE)));
    }

    @Transactional
    public int recoverMissedCutoffs() {
        ensureOpenCycle(TaskRecurrence.WEEKLY);

        // Ensure open monthly/quarterly cycle if active templates exist for them
        for (TaskRecurrence rec : List.of(TaskRecurrence.MONTHLY, TaskRecurrence.QUARTERLY)) {
            if (!templateRepository.findByActiveTrueAndRecurrenceOrderByIdAsc(rec).isEmpty()) {
                ensureOpenCycle(rec);
            }
        }

        OffsetDateTime now = OffsetDateTime.now(MERIDA_ZONE);
        List<TaskCycle> overdue = cycleRepository.findByClosedAtIsNullAndCutoffAtLessThanEqualOrderByCutoffAtAsc(now);
        int processed = 0;
        for (TaskCycle cycle : overdue) {
            log.info("Ejecutando corte pendiente para ciclo {} ({}, cutoff={})",
                    cycle.getId(), cycle.getRecurrenceType(), cycle.getCutoffAt());
            runCutoff(cycle.getRecurrenceType(), null, false);
            processed++;
        }
        return processed;
    }

    @Transactional
    public TaskDtos.CutoffResultResponse runCutoff(TaskRecurrence recurrence, Long actorUserId, boolean manual) {
        TaskRecurrence type = recurrence == null ? TaskRecurrence.WEEKLY : recurrence;
        ZonedDateTime nowZoned = ZonedDateTime.now(MERIDA_ZONE);
        OffsetDateTime now = nowZoned.toOffsetDateTime();

        TaskCycle current = ensureOpenCycle(type);

        // Gather all non-archived tasks belonging to this cycle (+ orphan tasks without cycleId during WEEKLY cutoff)
        boolean includeOrphans = (type == TaskRecurrence.WEEKLY);
        List<Task> tasksToArchive = taskRepository.findActiveForCutoff(current.getId(), includeOrphans);

        int total = tasksToArchive.size();
        int completed = 0;

        for (Task task : tasksToArchive) {
            if (task.getStatus() == TaskStatus.DONE) {
                completed++;
            }
            TaskStatus prevStatus = task.getStatus();
            task.setCycleId(current.getId());
            task.setArchived(true);
            task.setUpdatedAt(now);
            taskRepository.save(task);

            Map<String, Object> oldVal = new LinkedHashMap<>();
            oldVal.put("status", prevStatus.name());
            oldVal.put("archived", false);

            Map<String, Object> newVal = new LinkedHashMap<>();
            newVal.put("status", prevStatus.name());
            newVal.put("archived", true);
            newVal.put("cycleId", current.getId());

            auditService.record(
                    task.getId(),
                    actorUserId,
                    TaskAuditAction.ARCHIVED_CUTOFF,
                    oldVal,
                    newVal,
                    manual
                            ? "Archivada por corte manual (" + current.getLabel() + ")"
                            : "Archivada por corte automático (" + current.getLabel() + ")"
            );
        }

        current.setTotalTasks(total);
        current.setCompletedTasks(completed);
        current.setClosedAt(now);
        cycleRepository.save(current);

        // Open brand-new cycle strictly in the future
        TaskCycle nextCycle = createNewOpenCycle(type, nowZoned);

        // Spawn fresh TODO instances for every active template of this recurrence
        List<TaskTemplate> templates = templateRepository.findByActiveTrueAndRecurrenceOrderByIdAsc(type);
        int spawned = 0;
        for (TaskTemplate template : templates) {
            spawnTaskFromTemplate(template, nextCycle, actorUserId,
                    "Generada en corte (" + nextCycle.getLabel() + ")");
            spawned++;
        }

        log.info("Corte {} completado: ciclo cerrado={} (archivadas={}, completadas={}), nuevo ciclo={} (generadas={})",
                type, current.getId(), total, completed, nextCycle.getId(), spawned);

        return new TaskDtos.CutoffResultResponse(
                mapper.toCycleResponse(current, total, completed),
                mapper.toCycleResponse(nextCycle, spawned, 0),
                total,
                spawned
        );
    }

    @Transactional
    public Task spawnTaskFromTemplate(TaskTemplate template, TaskCycle cycle, Long actorUserId, String note) {
        Long assigneeId = resolveNextAssigneeAndAdvance(template);
        OffsetDateTime now = OffsetDateTime.now(MERIDA_ZONE);

        Task task = new Task();
        task.setTemplateId(template.getId());
        task.setCycleId(cycle.getId());
        task.setTitle(template.getTitle());
        task.setDescription(template.getDescription());
        task.setPriority(template.getPriority());
        task.setStatus(TaskStatus.TODO);
        task.setAssignedTo(assigneeId);
        task.setRequirePhoto(template.isRequirePhoto());
        task.setDueDate(cycle.getCutoffAt().atZoneSameInstant(MERIDA_ZONE).toLocalDate());
        task.setArchived(false);
        task.setCreatedBy(actorUserId);
        task.setUpdatedAt(now);

        Task saved = taskRepository.save(task);

        Map<String, Object> newVal = new LinkedHashMap<>();
        newVal.put("status", TaskStatus.TODO.name());
        newVal.put("assignedTo", assigneeId);
        newVal.put("templateId", template.getId());
        newVal.put("cycleId", cycle.getId());
        newVal.put("requirePhoto", template.isRequirePhoto());

        auditService.record(saved.getId(), actorUserId, TaskAuditAction.CREATED, null, newVal, note);
        return saved;
    }

    @Transactional(readOnly = true)
    public TaskDtos.CutoffInfoResponse getCutoffInfo() {
        TaskCycle active = cycleRepository
                .findFirstByRecurrenceTypeAndClosedAtIsNullOrderByStartedAtDesc(TaskRecurrence.WEEKLY)
                .orElse(null);

        List<Task> activeTasks = taskRepository.findByArchivedFalseOrderByCreatedAtDesc();
        int activeCount = activeTasks.size();
        int doneCount = (int) activeTasks.stream().filter(t -> t.getStatus() == TaskStatus.DONE).count();
        int pendingCount = activeCount - doneCount;

        String cutoffDay = settingService.getString("weekly_cutoff_day", "MONDAY");
        String cutoffTime = settingService.getString("weekly_cutoff_time", "08:05");

        TaskDtos.TaskCycleResponse cycleResp = active == null
                ? null
                : mapper.toCycleResponse(active, activeCount, doneCount);

        OffsetDateTime nextCutoff = active != null
                ? active.getCutoffAt()
                : computeNextCutoff(TaskRecurrence.WEEKLY, ZonedDateTime.now(MERIDA_ZONE)).toOffsetDateTime();

        return new TaskDtos.CutoffInfoResponse(
                cycleResp,
                nextCutoff,
                cutoffDay,
                cutoffTime,
                activeCount,
                pendingCount
        );
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.TaskCycleResponse> listCycles() {
        List<TaskCycle> cycles = cycleRepository.findAllByOrderByStartedAtDesc();
        List<TaskDtos.TaskCycleResponse> result = new ArrayList<>(cycles.size());
        for (TaskCycle c : cycles) {
            if (c.getClosedAt() == null) {
                List<Task> liveTasks = c.getRecurrenceType() == TaskRecurrence.WEEKLY
                        ? taskRepository.findActiveForCutoff(c.getId(), true)
                        : taskRepository.findByArchivedFalseAndCycleId(c.getId());
                int total = liveTasks.size();
                int done = (int) liveTasks.stream().filter(t -> t.getStatus() == TaskStatus.DONE).count();
                result.add(mapper.toCycleResponse(c, total, done));
            } else {
                result.add(mapper.toCycleResponse(c, null, null));
            }
        }
        return result;
    }

    private Long resolveNextAssigneeAndAdvance(TaskTemplate template) {
        if (template.getAssignmentMode() == AssignmentMode.FIXED) {
            return template.getFixedUserId();
        }
        List<Long> rotation = template.getRotationUserIds();
        if (rotation == null || rotation.isEmpty()) {
            return template.getFixedUserId();
        }
        int idx = Math.floorMod(template.getRotationCursor(), rotation.size());
        Long chosen = rotation.get(idx);
        template.setRotationCursor((idx + 1) % rotation.size());
        template.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        templateRepository.save(template);
        return chosen;
    }

    private TaskCycle createNewOpenCycle(TaskRecurrence recurrence, ZonedDateTime startZoned) {
        ZonedDateTime cutoffZoned = computeNextCutoff(recurrence, startZoned);
        TaskCycle cycle = new TaskCycle();
        cycle.setRecurrenceType(recurrence);
        cycle.setStartedAt(startZoned.toOffsetDateTime());
        cycle.setCutoffAt(cutoffZoned.toOffsetDateTime());
        cycle.setLabel(buildCycleLabel(recurrence, startZoned, cutoffZoned));
        cycle.setTotalTasks(0);
        cycle.setCompletedTasks(0);
        return cycleRepository.save(cycle);
    }

    ZonedDateTime computeNextCutoff(TaskRecurrence recurrence, ZonedDateTime fromZoned) {
        LocalTime cutoffTime = parseTime(settingService.getString("weekly_cutoff_time", "08:05"));
        return switch (recurrence) {
            case WEEKLY -> {
                DayOfWeek day = parseDayOfWeek(settingService.getString("weekly_cutoff_day", "MONDAY"));
                ZonedDateTime candidate = fromZoned.with(TemporalAdjusters.nextOrSame(day))
                        .with(cutoffTime)
                        .withSecond(0)
                        .withNano(0);
                if (!candidate.isAfter(fromZoned)) {
                    candidate = candidate.plusWeeks(1);
                }
                yield candidate;
            }
            case MONTHLY -> {
                LocalDate nextFirst = fromZoned.toLocalDate().withDayOfMonth(1).plusMonths(1);
                yield ZonedDateTime.of(nextFirst, cutoffTime, MERIDA_ZONE);
            }
            case QUARTERLY -> {
                int currentQuarterStartMonth = ((fromZoned.getMonthValue() - 1) / 3) * 3 + 1;
                LocalDate nextQuarter = LocalDate.of(fromZoned.getYear(), currentQuarterStartMonth, 1).plusMonths(3);
                yield ZonedDateTime.of(nextQuarter, cutoffTime, MERIDA_ZONE);
            }
        };
    }

    private String buildCycleLabel(TaskRecurrence recurrence, ZonedDateTime start, ZonedDateTime cutoff) {
        return switch (recurrence) {
            case WEEKLY -> {
                int week = start.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR);
                int year = start.get(IsoFields.WEEK_BASED_YEAR);
                String sMonth = MONTHS_ES[start.getMonthValue() - 1];
                String eMonth = MONTHS_ES[cutoff.getMonthValue() - 1];
                String range = sMonth.equals(eMonth)
                        ? start.getDayOfMonth() + "–" + cutoff.getDayOfMonth() + " " + eMonth
                        : start.getDayOfMonth() + " " + sMonth + "–" + cutoff.getDayOfMonth() + " " + eMonth;
                yield String.format("Semana %d-W%02d (%s)", year, week, range);
            }
            case MONTHLY -> FULL_MONTHS_ES[start.getMonthValue() - 1] + " " + start.getYear();
            case QUARTERLY -> {
                int q = ((start.getMonthValue() - 1) / 3) + 1;
                yield "Trimestre Q" + q + " " + start.getYear();
            }
        };
    }

    private DayOfWeek parseDayOfWeek(String raw) {
        try {
            return DayOfWeek.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (Exception e) {
            return DayOfWeek.MONDAY;
        }
    }

    private LocalTime parseTime(String raw) {
        try {
            return LocalTime.parse(raw.trim());
        } catch (Exception e) {
            return LocalTime.of(8, 5);
        }
    }
}
