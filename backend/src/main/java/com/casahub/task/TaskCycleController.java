package com.casahub.task;

import com.casahub.security.UserPrincipal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tasks")
public class TaskCycleController {

    private final TaskCycleService cycleService;
    private final TaskService taskService;
    private final TaskComplianceService complianceService;

    public TaskCycleController(
            TaskCycleService cycleService,
            TaskService taskService,
            TaskComplianceService complianceService
    ) {
        this.cycleService = cycleService;
        this.taskService = taskService;
        this.complianceService = complianceService;
    }

    @GetMapping("/cycles")
    public List<TaskDtos.TaskCycleResponse> listCycles() {
        return cycleService.listCycles();
    }

    @GetMapping("/cycles/{id}/tasks")
    public List<TaskDtos.TaskResponse> listCycleTasks(@PathVariable Long id) {
        return taskService.listCycleTasks(id);
    }

    @PostMapping("/cycles/run-cutoff")
    @PreAuthorize("hasRole('ADMIN')")
    public TaskDtos.CutoffResultResponse runCutoff(
            @RequestParam(defaultValue = "WEEKLY") TaskRecurrence recurrence,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return cycleService.runCutoff(recurrence, principal.getId(), true);
    }

    @GetMapping("/compliance")
    public TaskDtos.ComplianceReportResponse compliance(@RequestParam(required = false) Long cycleId) {
        return complianceService.getComplianceReport(cycleId);
    }
}
