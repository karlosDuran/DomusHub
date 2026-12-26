package com.casahub.task;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tasks/templates")
@PreAuthorize("hasRole('ADMIN')")
public class TaskTemplateController {

    private final TaskTemplateService templateService;

    public TaskTemplateController(TaskTemplateService templateService) {
        this.templateService = templateService;
    }

    @GetMapping
    public List<TaskDtos.TaskTemplateResponse> list() {
        return templateService.listAll();
    }

    @PostMapping
    public ResponseEntity<TaskDtos.TaskTemplateResponse> create(
            @Valid @RequestBody TaskDtos.SaveTemplateRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        TaskDtos.TaskTemplateResponse created = templateService.create(req, principal.getId());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public TaskDtos.TaskTemplateResponse update(
            @PathVariable Long id,
            @Valid @RequestBody TaskDtos.SaveTemplateRequest req
    ) {
        return templateService.update(id, req);
    }

    @PostMapping("/{id}/spawn")
    public ResponseEntity<TaskDtos.TaskResponse> spawnNow(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        TaskDtos.TaskResponse task = templateService.spawnNow(id, principal.getId());
        return ResponseEntity.status(HttpStatus.CREATED).body(task);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        templateService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
