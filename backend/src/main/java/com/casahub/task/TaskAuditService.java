package com.casahub.task;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class TaskAuditService {

    private final TaskAuditLogRepository auditLogRepository;
    private final ObjectMapper objectMapper;

    public TaskAuditService(TaskAuditLogRepository auditLogRepository, ObjectMapper objectMapper) {
        this.auditLogRepository = auditLogRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public TaskAuditLog record(Long taskId, Long actorUserId, TaskAuditAction action, Object oldValue, Object newValue, String note) {
        JsonNode oldNode = oldValue == null ? null : objectMapper.valueToTree(oldValue);
        JsonNode newNode = newValue == null ? null : objectMapper.valueToTree(newValue);
        TaskAuditLog entry = new TaskAuditLog(taskId, actorUserId, action, oldNode, newNode, note);
        return auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public List<TaskAuditLog> listForTask(Long taskId) {
        return auditLogRepository.findByTaskIdOrderByCreatedAtDesc(taskId);
    }
}
