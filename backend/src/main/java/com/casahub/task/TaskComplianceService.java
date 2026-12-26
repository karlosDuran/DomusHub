package com.casahub.task;

import com.casahub.security.User;
import com.casahub.security.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class TaskComplianceService {

    private final TaskCycleRepository cycleRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final TaskMapper mapper;

    public TaskComplianceService(
            TaskCycleRepository cycleRepository,
            TaskRepository taskRepository,
            UserRepository userRepository,
            TaskMapper mapper
    ) {
        this.cycleRepository = cycleRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public TaskDtos.ComplianceReportResponse getComplianceReport(Long cycleId) {
        TaskCycle cycle;
        if (cycleId != null) {
            cycle = cycleRepository.findById(cycleId)
                    .orElseThrow(() -> new NoSuchElementException("Ciclo no encontrado."));
        } else {
            cycle = cycleRepository
                    .findFirstByRecurrenceTypeAndClosedAtIsNullOrderByStartedAtDesc(TaskRecurrence.WEEKLY)
                    .orElseGet(() -> cycleRepository.findAllByOrderByStartedAtDesc().stream().findFirst().orElse(null));
        }

        List<User> activeUsers = userRepository.findByActiveTrueOrderByIdAsc();
        if (cycle == null) {
            List<TaskDtos.UserComplianceRow> emptyRows = activeUsers.stream()
                    .map(u -> new TaskDtos.UserComplianceRow(mapper.toUserRef(u), 0, 0, 0, 0, 0, null))
                    .toList();
            return new TaskDtos.ComplianceReportResponse(null, 0, 0, null, emptyRows);
        }

        List<Task> tasks;
        if (cycle.getClosedAt() == null && cycle.getRecurrenceType() == TaskRecurrence.WEEKLY) {
            tasks = taskRepository.findActiveForCutoff(cycle.getId(), true);
        } else {
            tasks = taskRepository.findByCycleIdOrderByStatusAscCreatedAtDesc(cycle.getId());
        }

        int totalTasks = tasks.size();
        int completedTasks = (int) tasks.stream().filter(t -> t.getStatus() == TaskStatus.DONE).count();
        Integer overallPct = totalTasks == 0 ? null : (int) Math.round((completedTasks * 100.0) / totalTasks);

        Map<Long, int[]> stats = new LinkedHashMap<>();
        // int[] = [assigned, completed, delegatedOut, delegatedIn]
        for (User u : activeUsers) {
            stats.put(u.getId(), new int[4]);
        }

        for (Task t : tasks) {
            if (t.getAssignedTo() != null) {
                int[] s = stats.computeIfAbsent(t.getAssignedTo(), k -> new int[4]);
                s[0]++;
                if (t.getStatus() == TaskStatus.DONE) {
                    s[1]++;
                }
                if (t.getDelegatedFrom() != null) {
                    s[3]++;
                }
            }
            if (t.getDelegatedFrom() != null) {
                int[] fromStats = stats.computeIfAbsent(t.getDelegatedFrom(), k -> new int[4]);
                fromStats[2]++;
            }
        }

        Map<Long, TaskDtos.UserRef> allUsers = mapper.loadUserRefMap();
        List<TaskDtos.UserComplianceRow> rows = new ArrayList<>();
        for (Map.Entry<Long, int[]> entry : stats.entrySet()) {
            TaskDtos.UserRef ref = allUsers.get(entry.getKey());
            if (ref == null) continue;
            int assigned = entry.getValue()[0];
            int completed = entry.getValue()[1];
            int pending = Math.max(0, assigned - completed);
            int delegatedOut = entry.getValue()[2];
            int delegatedIn = entry.getValue()[3];
            Integer pct = assigned == 0 ? null : (int) Math.round((completed * 100.0) / assigned);
            rows.add(new TaskDtos.UserComplianceRow(ref, assigned, completed, pending, delegatedOut, delegatedIn, pct));
        }

        // Sort highest compliance first, with users who have assigned tasks ahead of those with 0
        rows.sort(Comparator
                .comparing((TaskDtos.UserComplianceRow r) -> r.compliancePercent() == null ? -1 : r.compliancePercent(), Comparator.reverseOrder())
                .thenComparing(TaskDtos.UserComplianceRow::completed, Comparator.reverseOrder())
                .thenComparing(r -> r.user().name()));

        TaskDtos.TaskCycleResponse cycleDto = mapper.toCycleResponse(cycle, totalTasks, completedTasks);
        return new TaskDtos.ComplianceReportResponse(cycleDto, totalTasks, completedTasks, overallPct, rows);
    }
}
