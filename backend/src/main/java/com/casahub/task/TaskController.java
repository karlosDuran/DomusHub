package com.casahub.task;

import com.casahub.security.UserPrincipal;
import com.casahub.security.UserRole;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/tasks")
public class TaskController {

    private final TaskService taskService;
    private final TaskCycleService cycleService;

    public TaskController(TaskService taskService, TaskCycleService cycleService) {
        this.taskService = taskService;
        this.cycleService = cycleService;
    }

    @GetMapping
    public List<TaskDtos.TaskResponse> list(@RequestParam(required = false) Long assignedTo) {
        return taskService.listActiveTasks(assignedTo);
    }

    @GetMapping("/cutoff-info")
    public TaskDtos.CutoffInfoResponse cutoffInfo() {
        return cycleService.getCutoffInfo();
    }

    @GetMapping("/{id}")
    public TaskDtos.TaskDetailResponse detail(@PathVariable Long id) {
        return taskService.getDetail(id);
    }

    @PostMapping
    public ResponseEntity<TaskDtos.TaskResponse> create(
            @Valid @RequestBody TaskDtos.CreateTaskRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        TaskDtos.TaskResponse created = taskService.createTask(req, principal.getId());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public TaskDtos.TaskResponse update(
            @PathVariable Long id,
            @Valid @RequestBody TaskDtos.UpdateTaskRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return taskService.updateTask(id, req, principal.getId());
    }

    @PatchMapping("/{id}/status")
    public TaskDtos.TaskResponse updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody TaskDtos.UpdateTaskStatusRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return taskService.updateStatus(id, req.status(), principal.getId());
    }

    @PostMapping(value = "/{id}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public TaskDtos.TaskDetailResponse uploadPhoto(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "caption", required = false) String caption,
            @RequestParam(value = "completeTask", defaultValue = "false") boolean completeTask,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return taskService.addPhoto(id, file, caption, completeTask, principal.getId());
    }

    @PostMapping("/{id}/delegate")
    public TaskDtos.TaskResponse delegate(
            @PathVariable Long id,
            @Valid @RequestBody TaskDtos.DelegateTaskRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return taskService.delegateTask(id, req, principal.getId());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        taskService.deleteTask(id, principal.getId(), principal.getRole() == UserRole.ADMIN);
        return ResponseEntity.noContent().build();
    }
}
