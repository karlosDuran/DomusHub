package com.casahub.task;

import com.casahub.CasaHubApplication;
import com.casahub.common.BusinessRuleException;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
public class TaskTemplateService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);

    private final TaskTemplateRepository templateRepository;
    private final UserRepository userRepository;
    private final TaskCycleService cycleService;
    private final TaskMapper mapper;

    public TaskTemplateService(
            TaskTemplateRepository templateRepository,
            UserRepository userRepository,
            TaskCycleService cycleService,
            TaskMapper mapper
    ) {
        this.templateRepository = templateRepository;
        this.userRepository = userRepository;
        this.cycleService = cycleService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.TaskTemplateResponse> listAll() {
        Map<Long, TaskDtos.UserRef> users = mapper.loadUserRefMap();
        return templateRepository.findAllByOrderByActiveDescTitleAsc().stream()
                .map(t -> mapper.toTemplateResponse(t, users))
                .toList();
    }

    @Transactional
    public TaskDtos.TaskTemplateResponse create(TaskDtos.SaveTemplateRequest req, Long actorUserId) {
        TaskTemplate template = new TaskTemplate();
        applyAndValidate(template, req);
        template.setCreatedBy(actorUserId);
        template.setRotationCursor(0);
        template.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));

        TaskTemplate saved = templateRepository.save(template);

        if (Boolean.TRUE.equals(req.spawnNow()) && saved.isActive()) {
            TaskCycle cycle = cycleService.ensureOpenCycle(saved.getRecurrence());
            cycleService.spawnTaskFromTemplate(saved, cycle, actorUserId, "Instancia inicial desde plantilla");
        }

        return mapper.toTemplateResponse(saved, mapper.loadUserRefMap());
    }

    @Transactional
    public TaskDtos.TaskTemplateResponse update(Long id, TaskDtos.SaveTemplateRequest req) {
        TaskTemplate template = templateRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Plantilla no encontrada."));

        applyAndValidate(template, req);
        if (template.getAssignmentMode() == AssignmentMode.ROTATION && !template.getRotationUserIds().isEmpty()) {
            template.setRotationCursor(Math.floorMod(template.getRotationCursor(), template.getRotationUserIds().size()));
        } else {
            template.setRotationCursor(0);
        }
        template.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));

        TaskTemplate saved = templateRepository.save(template);
        return mapper.toTemplateResponse(saved, mapper.loadUserRefMap());
    }

    @Transactional
    public TaskDtos.TaskResponse spawnNow(Long id, Long actorUserId) {
        TaskTemplate template = templateRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Plantilla no encontrada."));
        if (!template.isActive()) {
            throw new BusinessRuleException("TEMPLATE_INACTIVE", "Activa la plantilla antes de generar una instancia.");
        }
        TaskCycle cycle = cycleService.ensureOpenCycle(template.getRecurrence());
        Task spawned = cycleService.spawnTaskFromTemplate(template, cycle, actorUserId, "Generada manualmente desde plantilla");
        return mapper.toTaskResponse(spawned, mapper.loadUserRefMap(), 0, List.of());
    }

    @Transactional
    public void delete(Long id) {
        if (!templateRepository.existsById(id)) {
            throw new NoSuchElementException("Plantilla no encontrada.");
        }
        templateRepository.deleteById(id);
    }

    private void applyAndValidate(TaskTemplate template, TaskDtos.SaveTemplateRequest req) {
        template.setTitle(req.title().trim());
        template.setDescription(req.description() == null || req.description().isBlank() ? null : req.description().trim());
        template.setPriority(req.priority());
        template.setRecurrence(req.recurrence());
        template.setAssignmentMode(req.assignmentMode());
        template.setRequirePhoto(Boolean.TRUE.equals(req.requirePhoto()));
        if (req.active() != null) {
            template.setActive(req.active());
        }

        if (req.assignmentMode() == AssignmentMode.FIXED) {
            if (req.fixedUserId() == null) {
                throw new BusinessRuleException("FIXED_USER_REQUIRED", "Selecciona una persona fija para esta plantilla.");
            }
            validateUserExists(req.fixedUserId());
            template.setFixedUserId(req.fixedUserId());
            template.setRotationUserIds(List.of());
        } else {
            List<Long> ids = req.rotationUserIds() == null ? List.of() : req.rotationUserIds().stream()
                    .filter(Objects::nonNull)
                    .distinct()
                    .toList();
            if (ids.size() < 2) {
                throw new BusinessRuleException("ROTATION_MIN_USERS", "Selecciona al menos 2 personas para la rotación.");
            }
            for (Long uid : ids) {
                validateUserExists(uid);
            }
            template.setFixedUserId(null);
            template.setRotationUserIds(ids);
        }
    }

    private void validateUserExists(Long userId) {
        User u = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessRuleException("USER_NOT_FOUND", "Integrante no encontrado."));
        if (!u.isActive()) {
            throw new BusinessRuleException("USER_INACTIVE", "El integrante " + u.getName() + " está inactivo.");
        }
    }
}
