package com.casahub;

import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import com.casahub.task.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase2KanbanIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @TempDir
    static Path tempUploadsDir;

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("casahub.storage.uploads-dir", () -> tempUploadsDir.toAbsolutePath().toString());
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PinRateLimiter pinRateLimiter;
    @Autowired private TaskRepository taskRepository;
    @Autowired private TaskTemplateRepository templateRepository;
    @Autowired private TaskCycleRepository cycleRepository;
    @Autowired private TaskAuditLogRepository auditLogRepository;
    @Autowired private TaskCycleService cycleService;

    private User admin;
    private List<User> members;
    private Cookie adminCookie;
    private Cookie member1Cookie;

    @BeforeEach
    void setupCleanState() throws Exception {
        pinRateLimiter.reset();
        taskRepository.deleteAll();
        templateRepository.deleteAll();
        cycleRepository.deleteAll();
        cycleService.ensureOpenCycle(TaskRecurrence.WEEKLY);

        List<User> all = userRepository.findAllByOrderByIdAsc();
        admin = all.stream().filter(u -> u.getRole() == UserRole.ADMIN).findFirst().orElseThrow();
        members = all.stream().filter(u -> u.getRole() == UserRole.MEMBER).toList();
        assertThat(members).hasSizeGreaterThanOrEqualTo(3);

        adminCookie = loginAs(admin.getId(), "0000");
        member1Cookie = loginAs(members.get(0).getId(), "1234");
    }

    @Test
    void photoRequiredBlocksDoneUntilPhotoUploadedAndLogsAudit() throws Exception {
        // Create task requiring photo evidence
        MvcResult createRes = mockMvc.perform(post("/api/tasks")
                        .cookie(member1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Lavar trastes de la cena",
                                "priority", "HIGH",
                                "assignedTo", members.get(0).getId(),
                                "requirePhoto", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.requirePhoto").value(true))
                .andExpect(jsonPath("$.status").value("TODO"))
                .andReturn();

        long taskId = objectMapper.readTree(createRes.getResponse().getContentAsString()).get("id").asLong();

        // Attempting DONE without photo must fail with 400 PHOTO_REQUIRED
        mockMvc.perform(patch("/api/tasks/" + taskId + "/status")
                        .cookie(member1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "DONE"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHOTO_REQUIRED"));

        // Moving to IN_PROGRESS works without photo
        mockMvc.perform(patch("/api/tasks/" + taskId + "/status")
                        .cookie(member1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "IN_PROGRESS"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));

        // Upload photo + completeTask=true completes in 1 step and records PHOTO_ADDED + STATUS_CHANGED
        mockMvc.perform(multipart("/api/tasks/" + taskId + "/photos")
                        .file(samplePng("trastes.png"))
                        .param("caption", "Cocina limpia")
                        .param("completeTask", "true")
                        .cookie(member1Cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.task.status").value("DONE"))
                .andExpect(jsonPath("$.task.photoCount").value(1))
                .andExpect(jsonPath("$.photos", hasSize(1)))
                .andExpect(jsonPath("$.auditLogs[*].action", hasItems("CREATED", "STATUS_CHANGED", "PHOTO_ADDED")));
    }

    @Test
    void delegationChangesOnlyCurrentInstanceWithoutBreakingTemplateRotation() throws Exception {
        User m1 = members.get(0);
        User m2 = members.get(1);
        User m3 = members.get(2);

        // Members cannot manage templates (403)
        mockMvc.perform(get("/api/tasks/templates").cookie(member1Cookie))
                .andExpect(status().isForbidden());

        // Admin creates ROTATION template [m1, m2, m3] with immediate spawn
        MvcResult tplRes = mockMvc.perform(post("/api/tasks/templates")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Sacar basura orgánica",
                                "priority", "MEDIUM",
                                "recurrence", "WEEKLY",
                                "assignmentMode", "ROTATION",
                                "rotationUserIds", List.of(m1.getId(), m2.getId(), m3.getId()),
                                "requirePhoto", false,
                                "active", true,
                                "spawnNow", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.rotationCursor").value(1))
                .andExpect(jsonPath("$.nextAssignedUser.id").value(m2.getId()))
                .andReturn();

        long templateId = objectMapper.readTree(tplRes.getResponse().getContentAsString()).get("id").asLong();

        // Active task should be assigned to m1
        MvcResult listRes = mockMvc.perform(get("/api/tasks").cookie(member1Cookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].assignee.id").value(m1.getId()))
                .andReturn();
        long taskId = objectMapper.readTree(listRes.getResponse().getContentAsString()).get(0).get("id").asLong();

        // m1 delegates task to m3 with a reason
        mockMvc.perform(post("/api/tasks/" + taskId + "/delegate")
                        .cookie(member1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "toUserId", m3.getId(),
                                "reason", "Salgo tarde de la uni"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignee.id").value(m3.getId()))
                .andExpect(jsonPath("$.delegatedFrom.id").value(m1.getId()))
                .andExpect(jsonPath("$.delegatedReason").value("Salgo tarde de la uni"));

        // Verify template rotationCursor was NOT altered by delegation
        TaskTemplate tplAfterDelegation = templateRepository.findById(templateId).orElseThrow();
        assertThat(tplAfterDelegation.getRotationCursor()).isEqualTo(1);

        // Audit log contains DELEGATED
        assertThat(auditLogRepository.findByTaskIdOrderByCreatedAtDesc(taskId))
                .extracting(TaskAuditLog::getAction)
                .contains(TaskAuditAction.DELEGATED);

        // Run weekly cutoff -> next instance must go to m2 (NOT m1 or m3!)
        mockMvc.perform(post("/api/tasks/cycles/run-cutoff")
                        .param("recurrence", "WEEKLY")
                        .cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.archivedTasks").value(1))
                .andExpect(jsonPath("$.spawnedTasks").value(1));

        mockMvc.perform(get("/api/tasks").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].assignee.id").value(m2.getId()))
                .andExpect(jsonPath("$[0].delegatedFrom").isEmpty());
    }

    @Test
    void atomicCutoffArchivesDoneAndIncompleteAndSpawnsCleanZeroPhotoTasks() throws Exception {
        User m1 = members.get(0);

        // Template with requirePhoto=true and spawnNow=true
        mockMvc.perform(post("/api/tasks/templates")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Limpiar patio",
                                "priority", "HIGH",
                                "recurrence", "WEEKLY",
                                "assignmentMode", "FIXED",
                                "fixedUserId", m1.getId(),
                                "requirePhoto", true,
                                "active", true,
                                "spawnNow", true
                        ))))
                .andExpect(status().isCreated());

        // Unique task left incomplete (IN_PROGRESS)
        MvcResult uniqueRes = mockMvc.perform(post("/api/tasks")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Cambiar foco del garaje",
                                "priority", "LOW",
                                "assignedTo", m1.getId(),
                                "requirePhoto", false
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long uniqueTaskId = objectMapper.readTree(uniqueRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(patch("/api/tasks/" + uniqueTaskId + "/status")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "IN_PROGRESS"))))
                .andExpect(status().isOk());

        // Complete the template task with a photo
        List<Task> activeBefore = taskRepository.findByArchivedFalseOrderByCreatedAtDesc();
        Task templateTask = activeBefore.stream().filter(t -> t.getTemplateId() != null).findFirst().orElseThrow();
        mockMvc.perform(multipart("/api/tasks/" + templateTask.getId() + "/photos")
                        .file(samplePng("patio.png"))
                        .param("completeTask", "true")
                        .cookie(member1Cookie))
                .andExpect(status().isOk());

        // Run atomic cutoff
        MvcResult cutoffRes = mockMvc.perform(post("/api/tasks/cycles/run-cutoff")
                        .param("recurrence", "WEEKLY")
                        .cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.closedCycle.totalTasks").value(2))
                .andExpect(jsonPath("$.closedCycle.completedTasks").value(1))
                .andExpect(jsonPath("$.archivedTasks").value(2))
                .andExpect(jsonPath("$.spawnedTasks").value(1))
                .andReturn();

        long closedCycleId = objectMapper.readTree(cutoffRes.getResponse().getContentAsString())
                .get("closedCycle").get("id").asLong();

        // Both archived tasks belong to closedCycle and have ARCHIVED_CUTOFF audit entries
        mockMvc.perform(get("/api/tasks/cycles/" + closedCycleId + "/tasks").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[*].archived", everyItem(is(true))));

        assertThat(auditLogRepository.findByTaskIdOrderByCreatedAtDesc(templateTask.getId()))
                .extracting(TaskAuditLog::getAction)
                .contains(TaskAuditAction.ARCHIVED_CUTOFF);
        assertThat(auditLogRepository.findByTaskIdOrderByCreatedAtDesc(uniqueTaskId))
                .extracting(TaskAuditLog::getAction)
                .contains(TaskAuditAction.ARCHIVED_CUTOFF);

        // Fresh spawned task is TODO with 0 photos (no carried-over evidence)
        mockMvc.perform(get("/api/tasks").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].title").value("Limpiar patio"))
                .andExpect(jsonPath("$[0].status").value("TODO"))
                .andExpect(jsonPath("$[0].photoCount").value(0));
    }

    @Test
    void missedCutoffRecoveryClosesOverdueCycleAutomatically() {
        TaskCycle openCycle = cycleRepository
                .findFirstByRecurrenceTypeAndClosedAtIsNullOrderByStartedAtDesc(TaskRecurrence.WEEKLY)
                .orElseThrow();

        // Simulate power outage / missed cutoff 2 hours ago
        openCycle.setCutoffAt(OffsetDateTime.now().minusHours(2));
        cycleRepository.save(openCycle);

        int recovered = cycleService.recoverMissedCutoffs();
        assertThat(recovered).isEqualTo(1);

        TaskCycle closed = cycleRepository.findById(openCycle.getId()).orElseThrow();
        assertThat(closed.getClosedAt()).isNotNull();

        TaskCycle nextOpen = cycleRepository
                .findFirstByRecurrenceTypeAndClosedAtIsNullOrderByStartedAtDesc(TaskRecurrence.WEEKLY)
                .orElseThrow();
        assertThat(nextOpen.getId()).isNotEqualTo(openCycle.getId());
        assertThat(nextOpen.getCutoffAt()).isAfter(OffsetDateTime.now());
    }

    @Test
    void complianceReportCalculatesAccuratePerMemberPercentages() throws Exception {
        User m1 = members.get(0);
        User m2 = members.get(1);

        // Task 1: m1 completes it
        long t1 = createSimpleTask("Barrer sala", m1.getId(), adminCookie);
        mockMvc.perform(patch("/api/tasks/" + t1 + "/status")
                        .cookie(member1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "DONE"))))
                .andExpect(status().isOk());

        // Task 2: m1 leaves it TODO
        createSimpleTask("Limpiar ventanas", m1.getId(), adminCookie);

        // Task 3: originally m1, delegated to m2 and completed by m2
        long t3 = createSimpleTask("Regar plantas", m1.getId(), adminCookie);
        mockMvc.perform(post("/api/tasks/" + t3 + "/delegate")
                        .cookie(member1Cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("toUserId", m2.getId(), "reason", "Viaje"))))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/tasks/" + t3 + "/status")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "DONE"))))
                .andExpect(status().isOk());

        // Check compliance report: overall 2/3 (67%), m1: 1/2 (50%, delegatedOut=1), m2: 1/1 (100%, delegatedIn=1)
        MvcResult compRes = mockMvc.perform(get("/api/tasks/compliance").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalTasks").value(3))
                .andExpect(jsonPath("$.completedTasks").value(2))
                .andExpect(jsonPath("$.overallPercent").value(67))
                .andReturn();

        JsonNode usersNode = objectMapper.readTree(compRes.getResponse().getContentAsString()).get("users");
        JsonNode m1Row = findUserRow(usersNode, m1.getId());
        JsonNode m2Row = findUserRow(usersNode, m2.getId());

        assertThat(m1Row.get("assigned").asInt()).isEqualTo(2);
        assertThat(m1Row.get("completed").asInt()).isEqualTo(1);
        assertThat(m1Row.get("pending").asInt()).isEqualTo(1);
        assertThat(m1Row.get("delegatedOut").asInt()).isEqualTo(1);
        assertThat(m1Row.get("compliancePercent").asInt()).isEqualTo(50);

        assertThat(m2Row.get("assigned").asInt()).isEqualTo(1);
        assertThat(m2Row.get("completed").asInt()).isEqualTo(1);
        assertThat(m2Row.get("delegatedIn").asInt()).isEqualTo(1);
        assertThat(m2Row.get("compliancePercent").asInt()).isEqualTo(100);
    }

    private long createSimpleTask(String title, Long assignedTo, Cookie cookie) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/tasks")
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", title,
                                "priority", "MEDIUM",
                                "assignedTo", assignedTo,
                                "requirePhoto", false
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private JsonNode findUserRow(JsonNode usersNode, Long userId) {
        for (JsonNode row : usersNode) {
            if (row.get("user").get("id").asLong() == userId) {
                return row;
            }
        }
        throw new AssertionError("User row not found: " + userId);
    }

    private MockMultipartFile samplePng(String name) throws Exception {
        BufferedImage img = new BufferedImage(300, 200, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(new Color(0x1E5BFF));
        g.fillRect(0, 0, 300, 200);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        return new MockMultipartFile("file", name, "image/png", baos.toByteArray());
    }

    private Cookie loginAs(Long userId, String pin) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("userId", userId, "pin", pin))))
                .andExpect(status().isOk())
                .andReturn();
        String setCookie = res.getResponse().getHeader("Set-Cookie");
        assertThat(setCookie).isNotNull();
        String prefix = "casahub_token=";
        int start = setCookie.indexOf(prefix);
        int end = setCookie.indexOf(';', start);
        String val = end > 0 ? setCookie.substring(start + prefix.length(), end) : setCookie.substring(start + prefix.length());
        return new Cookie("casahub_token", val);
    }
}
