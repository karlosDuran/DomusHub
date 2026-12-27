package com.casahub;

import com.casahub.agent.AgentActionStatus;
import com.casahub.agent.AgentConversationRepository;
import com.casahub.agent.AgentPendingActionRepository;
import com.casahub.directory.DirectoryContact;
import com.casahub.directory.DirectoryContactRepository;
import com.casahub.directory.ServiceType;
import com.casahub.inventory.Product;
import com.casahub.inventory.ProductCategory;
import com.casahub.inventory.ProductLocation;
import com.casahub.inventory.ProductRepository;
import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import com.casahub.shopping.ShoppingItemSource;
import com.casahub.shopping.ShoppingListItem;
import com.casahub.shopping.ShoppingListItemRepository;
import com.casahub.task.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentLinkedQueue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase7AgentDashboardIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @TempDir
    static Path tempUploadsDir;

    private static HttpServer mockAiServer;
    private static final Queue<String> queuedAiResponses = new ConcurrentLinkedQueue<>();
    private static final List<String> capturedRequests = Collections.synchronizedList(new ArrayList<>());

    @BeforeAll
    static void startMockAi() throws Exception {
        mockAiServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockAiServer.createContext("/v1/chat/completions", exchange -> {
            String reqBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            capturedRequests.add(reqBody);
            String resp = queuedAiResponses.poll();
            if (resp == null) {
                resp = """
                        {"id":"chatcmpl-default","choices":[{"index":0,"message":{"role":"assistant","content":"Listo."},"finish_reason":"stop"}]}
                        """;
            }
            byte[] bytes = resp.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        mockAiServer.start();
    }

    @AfterAll
    static void stopMockAi() {
        if (mockAiServer != null) mockAiServer.stop(0);
    }

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("casahub.storage.uploads-dir", () -> tempUploadsDir.toAbsolutePath().toString());
        registry.add("casahub.ai.base-url", () -> "http://127.0.0.1:" + mockAiServer.getAddress().getPort() + "/v1");
        registry.add("casahub.ai.api-key", () -> "test-key");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PinRateLimiter pinRateLimiter;
    @Autowired private AgentPendingActionRepository actionRepository;
    @Autowired private AgentConversationRepository conversationRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ShoppingListItemRepository shoppingRepository;
    @Autowired private DirectoryContactRepository contactRepository;
    @Autowired private TaskRepository taskRepository;

    private Cookie memberCookie;
    private User member;

    @BeforeEach
    void setup() throws Exception {
        pinRateLimiter.reset();
        queuedAiResponses.clear();
        capturedRequests.clear();
        actionRepository.deleteAll();
        conversationRepository.deleteAll();
        shoppingRepository.deleteAll();
        productRepository.deleteAll();
        contactRepository.deleteAll();
        taskRepository.deleteAll();

        member = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER)
                .findFirst()
                .orElseThrow();
        memberCookie = loginAs(member.getId(), "1234");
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

    @Test
    void dashboardTodayAggregatesAllHouseholdModulesInSingleCall() throws Exception {
        Product milk = new Product();
        milk.setName("Leche Entera");
        milk.setCategory(ProductCategory.DESPENSA);
        milk.setLocation(ProductLocation.REFRI);
        milk.setQuantity(new BigDecimal("1.00"));
        milk.setMinStock(new BigDecimal("2.00"));
        milk.setUnit("L");
        milk.setExpiryDate(LocalDate.now().plusDays(3));
        productRepository.save(milk);

        mockMvc.perform(get("/api/dashboard/today").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.today").isNotEmpty())
                .andExpect(jsonPath("$.activeAgentModel").isNotEmpty())
                .andExpect(jsonPath("$.inventorySummary.lowStockCount").value(1))
                .andExpect(jsonPath("$.expiringProducts", hasSize(1)))
                .andExpect(jsonPath("$.expiringProducts[0].name").value("Leche Entera"))
                .andExpect(jsonPath("$.todayMenu.date").isNotEmpty())
                .andExpect(jsonPath("$.monthExpenses.month").isNotEmpty());
    }

    @Test
    void agentReadToolsQueryRealPostgresWithoutHallucination() throws Exception {
        DirectoryContact gas = new DirectoryContact();
        gas.setName("Gas Zeta Mérida");
        gas.setServiceType(ServiceType.GAS);
        gas.setPhone("999-111-2233");
        gas.setWhatsapp("9991112233");
        contactRepository.save(gas);

        // Round 1: LLM calls search_directory("gas")
        queuedAiResponses.add("""
                {
                  "id": "c1",
                  "choices": [{
                    "index": 0,
                    "message": {
                      "role": "assistant",
                      "content": "",
                      "tool_calls": [{
                        "id": "call_dir_1",
                        "type": "function",
                        "function": {
                          "name": "search_directory",
                          "arguments": "{\\"search\\": \\"gas\\"}"
                        }
                      }]
                    }
                  }]
                }
                """);
        // Round 2: LLM answers using tool output
        queuedAiResponses.add("""
                {
                  "id": "c2",
                  "choices": [{
                    "index": 0,
                    "message": {
                      "role": "assistant",
                      "content": "El teléfono de Gas Zeta Mérida es 999-111-2233."
                    }
                  }]
                }
                """);

        mockMvc.perform(post("/api/agent/chat")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "¿Cuál es el teléfono del gas?"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assistantMessage.content", containsString("999-111-2233")))
                .andExpect(jsonPath("$.assistantMessage.toolsUsed", hasItem("search_directory")))
                .andExpect(jsonPath("$.createdActions", hasSize(0)));

        // Verify the tool output passed into Round 2 actually contained the real PostgreSQL phone number
        assertThat(capturedRequests).hasSize(2);
        assertThat(capturedRequests.get(1)).contains("Gas Zeta Mérida").contains("999-111-2233");
    }

    @Test
    void agentWriteActionRequiresConfirmAndNeverMutatesBeforeConfirm() throws Exception {
        queuedAiResponses.add("""
                {
                  "id": "c1",
                  "choices": [{
                    "index": 0,
                    "message": {
                      "role": "assistant",
                      "content": "",
                      "tool_calls": [{
                        "id": "call_shop_1",
                        "type": "function",
                        "function": {
                          "name": "propose_add_shopping_item",
                          "arguments": "{\\"name\\": \\"Huevos\\", \\"quantity\\": 2, \\"unit\\": \\"paq\\", \\"category\\": \\"DESPENSA\\"}"
                        }
                      }]
                    }
                  }]
                }
                """);
        queuedAiResponses.add("""
                {
                  "id": "c2",
                  "choices": [{
                    "index": 0,
                    "message": {
                      "role": "assistant",
                      "content": "Listo, confirma abajo para agregar 2 paq de Huevos a la Lista de Compras."
                    }
                  }]
                }
                """);

        MvcResult chatRes = mockMvc.perform(post("/api/agent/chat")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Agrega 2 paquetes de huevos a la lista"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdActions", hasSize(1)))
                .andExpect(jsonPath("$.createdActions[0].status").value("PENDING"))
                .andExpect(jsonPath("$.createdActions[0].actionType").value("ADD_SHOPPING_ITEM"))
                .andReturn();

        // CRITICAL: Must NOT have mutated shopping_list_items before /confirm!
        assertThat(shoppingRepository.count()).isZero();

        long actionId = objectMapper.readTree(chatRes.getResponse().getContentAsString())
                .path("createdActions").path(0).path("id").asLong();

        // Confirm action -> now creates ShoppingListItem with source=AGENT
        mockMvc.perform(post("/api/agent/actions/" + actionId + "/confirm").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.resultMessage", containsString("Huevos")));

        List<ShoppingListItem> items = shoppingRepository.findAll();
        assertThat(items).hasSize(1);
        assertThat(items.get(0).getName()).isEqualTo("Huevos");
        assertThat(items.get(0).getSource()).isEqualTo(ShoppingItemSource.AGENT);
    }

    @Test
    void agentEnforcesPhotoRequiredBlockOnTaskCompletion() throws Exception {
        // Create a task that REQUIRES photo evidence
        MvcResult taskRes = mockMvc.perform(post("/api/tasks")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Sacar la basura de la cocina",
                                "priority", "HIGH",
                                "assignedTo", member.getId(),
                                "requirePhoto", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long taskId = objectMapper.readTree(taskRes.getResponse().getContentAsString()).get("id").asLong();

        queuedAiResponses.add("""
                {
                  "id": "c1",
                  "choices": [{
                    "index": 0,
                    "message": {
                      "role": "assistant",
                      "content": "",
                      "tool_calls": [{
                        "id": "call_task_1",
                        "type": "function",
                        "function": {
                          "name": "propose_task_status_change",
                          "arguments": "{\\"taskTitle\\": \\"basura\\", \\"newStatus\\": \\"DONE\\"}"
                        }
                      }]
                    }
                  }]
                }
                """);
        queuedAiResponses.add("""
                {
                  "id": "c2",
                  "choices": [{
                    "index": 0,
                    "message": {
                      "role": "assistant",
                      "content": "Esta tarea exige evidencia fotográfica. Toca el botón de cámara para subir la foto."
                    }
                  }]
                }
                """);

        MvcResult chatRes = mockMvc.perform(post("/api/agent/chat")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("message", "Ya saqué la basura, márcala como hecha"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdActions", hasSize(1)))
                .andExpect(jsonPath("$.createdActions[0].status").value("BLOCKED_PHOTO"))
                .andExpect(jsonPath("$.createdActions[0].blockedTaskId").value(taskId))
                .andReturn();

        JsonNode actionNode = objectMapper.readTree(chatRes.getResponse().getContentAsString())
                .path("createdActions").path(0);
        long blockedActionId = actionNode.path("id").asLong();

        // Attempting to confirm a BLOCKED_PHOTO action MUST fail with 400 PHOTO_REQUIRED
        mockMvc.perform(post("/api/agent/actions/" + blockedActionId + "/confirm").cookie(memberCookie))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PHOTO_REQUIRED"));

        // Task status MUST still be TODO in PostgreSQL!
        Task dbTask = taskRepository.findById(taskId).orElseThrow();
        assertThat(dbTask.getStatus()).isEqualTo(TaskStatus.TODO);
        assertThat(actionRepository.findById(blockedActionId).orElseThrow().getStatus())
                .isEqualTo(AgentActionStatus.BLOCKED_PHOTO);
    }
}
