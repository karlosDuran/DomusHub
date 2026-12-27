package com.casahub;

import com.casahub.inventory.InventoryLogRepository;
import com.casahub.inventory.ProductAliasRepository;
import com.casahub.inventory.ProductRepository;
import com.casahub.receipt.ReceiptItemRepository;
import com.casahub.receipt.ReceiptRepository;
import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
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
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase4ReceiptsAiIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @TempDir
    static Path tempUploadsDir;

    private static HttpServer mockAiServer;
    private static final AtomicReference<String> mockChatContent = new AtomicReference<>();

    @BeforeAll
    static void startMockAi() throws Exception {
        mockAiServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);

        mockAiServer.createContext("/v1/models", exchange -> {
            byte[] body = """
                    {
                      "object": "list",
                      "data": [
                        {"id": "gemma-4-12b", "owned_by": "llama.cpp", "status": {"value": "loaded"}},
                        {"id": "qwen3.5-9b", "owned_by": "llama.cpp", "status": {"value": "unloaded"}},
                        {"id": "gpt-oss-20b", "owned_by": "llama.cpp", "status": {"value": "unloaded"}}
                      ]
                    }
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });

        mockAiServer.createContext("/v1/chat/completions", exchange -> {
            String content = mockChatContent.get();
            String escaped = new ObjectMapper().writeValueAsString(content);
            byte[] body = ("""
                    {
                      "id": "chatcmpl-test",
                      "choices": [
                        {"index": 0, "message": {"role": "assistant", "content": %s}}
                      ],
                      "usage": {"prompt_tokens": 420, "completion_tokens": 115}
                    }
                    """.formatted(escaped)).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(body);
            }
        });

        mockAiServer.start();
    }

    @AfterAll
    static void stopMockAi() {
        if (mockAiServer != null) {
            mockAiServer.stop(0);
        }
    }

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("casahub.storage.uploads-dir", () -> tempUploadsDir.toAbsolutePath().toString());
        registry.add("casahub.ai.base-url", () -> "http://127.0.0.1:" + mockAiServer.getAddress().getPort() + "/v1");
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PinRateLimiter pinRateLimiter;
    @Autowired private ReceiptRepository receiptRepository;
    @Autowired private ReceiptItemRepository receiptItemRepository;
    @Autowired private ProductAliasRepository aliasRepository;
    @Autowired private InventoryLogRepository inventoryLogRepository;
    @Autowired private ProductRepository productRepository;

    private User admin;
    private User member;
    private Cookie adminCookie;
    private Cookie memberCookie;

    @BeforeEach
    void setup() throws Exception {
        pinRateLimiter.reset();
        receiptItemRepository.deleteAll();
        receiptRepository.deleteAll();
        aliasRepository.deleteAll();
        inventoryLogRepository.deleteAll();
        productRepository.deleteAll();

        admin = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.ADMIN).findFirst().orElseThrow();
        member = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER).findFirst().orElseThrow();

        adminCookie = loginAs(admin.getId(), "0000");
        memberCookie = loginAs(member.getId(), "1234");
    }

    @Test
    void mixedReceiptScanConfirmLearnsAliasAndPackMultiplierAndReusesOnNextScan() throws Exception {
        // Simulate a thinking model wrapping JSON in <think> + ```json fences (tests tolerant parser!)
        mockChatContent.set("""
                <think>Leyendo ticket de Chedraui Merida...</think>
                ```json
                {
                  "store_name": "Chedraui",
                  "purchase_date": "2026-12-20",
                  "category": "Despensa",
                  "total_amount": 389.50,
                  "items": [
                    {
                      "raw_name": "LECH LALA 12PK ENT",
                      "clean_name": "Leche Lala Entera 1L",
                      "quantity": 1,
                      "unit_price": 324.00,
                      "subtotal": 324.00,
                      "unit": "L",
                      "category": "DESPENSA"
                    },
                    {
                      "raw_name": "BOLSA REUTILIZABLE",
                      "clean_name": "Bolsa ecológica",
                      "quantity": 1,
                      "unit_price": 65.50,
                      "subtotal": 65.50,
                      "unit": "pzas",
                      "category": "OTROS"
                    }
                  ]
                }
                ```
                """);

        // 1. Scan ticket -> extracts 2 items, both initially NEW
        MvcResult scanRes = mockMvc.perform(multipart("/api/receipts/scan")
                        .file(sampleTicketPng("chedraui.png"))
                        .param("mode", "INVENTORY_PURCHASE")
                        .cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.storeName").value("Chedraui"))
                .andExpect(jsonPath("$.totalAmount").value(389.50))
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].matchSource").value("NEW"))
                .andReturn();

        JsonNode scanJson = objectMapper.readTree(scanRes.getResponse().getContentAsString());
        String photoPath = scanJson.get("photoPath").asText();

        // 2. Confirm mixed receipt:
        //    - Line 1 (Leche 12-pack): addToInventory=true, quantity=1, packMultiplier=12 -> adds 12 L!
        //    - Line 2 (Bolsa): addToInventory=false -> must NOT enter inventory!
        Map<String, Object> confirmBody = Map.of(
                "mode", "INVENTORY_PURCHASE",
                "storeName", "Chedraui",
                "category", "Despensa",
                "purchaseDate", "2026-12-20",
                "totalAmount", 389.50,
                "paidByUserId", member.getId(),
                "photoPath", photoPath,
                "modelUsed", "gemma-4-12b",
                "items", List.of(
                        Map.of(
                                "rawTicketName", "LECH LALA 12PK ENT",
                                "normalizedName", "Leche Lala Entera 1L",
                                "quantity", 1,
                                "packMultiplier", 12,
                                "unitPrice", 324.00,
                                "subtotal", 324.00,
                                "addToInventory", true,
                                "location", "REFRI",
                                "productCategory", "DESPENSA",
                                "unit", "L"
                        ),
                        Map.of(
                                "rawTicketName", "BOLSA REUTILIZABLE",
                                "normalizedName", "Bolsa ecológica",
                                "quantity", 1,
                                "packMultiplier", 1,
                                "unitPrice", 65.50,
                                "subtotal", 65.50,
                                "addToInventory", false,
                                "unit", "pzas"
                        )
                )
        );

        MvcResult confirmRes = mockMvc.perform(post("/api/receipts/confirm")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(confirmBody)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.inventoryUpdatedCount").value(1))
                .andExpect(jsonPath("$.aliasesLearnedCount").value(1))
                .andReturn();

        long productId = objectMapper.readTree(confirmRes.getResponse().getContentAsString())
                .get("receipt").get("items").get(0).get("productId").asLong();

        // Verify inventory has ONLY 1 product (Leche) with quantity = 12 L (1 * 12)
        mockMvc.perform(get("/api/inventory").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(productId))
                .andExpect(jsonPath("$[0].quantity").value(12.0));

        // 3. Scan a second Chedraui ticket with the same cryptic text -> auto-matches via ALIAS with packMultiplier=12!
        mockMvc.perform(multipart("/api/receipts/scan")
                        .file(sampleTicketPng("chedraui2.png"))
                        .param("mode", "INVENTORY_PURCHASE")
                        .cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].matchSource").value("ALIAS"))
                .andExpect(jsonPath("$.items[0].matchedProductId").value(productId))
                .andExpect(jsonPath("$.items[0].packMultiplier").value(12.0));
    }

    @Test
    void directExpensePriceHistoryAndCsvExportWorkEndToEnd() throws Exception {
        // Confirm purchase at Chedraui ($27/L) and Walmart ($25/L) for the same product
        MvcResult first = mockMvc.perform(post("/api/receipts/confirm")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mode", "INVENTORY_PURCHASE",
                                "storeName", "Chedraui",
                                "category", "Despensa",
                                "purchaseDate", "2026-12-10",
                                "totalAmount", 54.00,
                                "paidByUserId", member.getId(),
                                "items", List.of(Map.of(
                                        "rawTicketName", "LECHE ALPURA 1L",
                                        "normalizedName", "Leche Alpura 1L",
                                        "quantity", 2,
                                        "packMultiplier", 1,
                                        "unitPrice", 27.00,
                                        "subtotal", 54.00,
                                        "addToInventory", true,
                                        "location", "REFRI",
                                        "productCategory", "DESPENSA",
                                        "unit", "L"
                                ))
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long productId = objectMapper.readTree(first.getResponse().getContentAsString())
                .get("receipt").get("items").get(0).get("productId").asLong();

        mockMvc.perform(post("/api/receipts/confirm")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mode", "INVENTORY_PURCHASE",
                                "storeName", "Walmart",
                                "category", "Despensa",
                                "purchaseDate", "2026-12-18",
                                "totalAmount", 50.00,
                                "paidByUserId", admin.getId(),
                                "items", List.of(Map.of(
                                        "rawTicketName", "ALPURA CLASICA 1L",
                                        "normalizedName", "Leche Alpura 1L",
                                        "quantity", 2,
                                        "packMultiplier", 1,
                                        "unitPrice", 25.00,
                                        "subtotal", 50.00,
                                        "addToInventory", true,
                                        "productId", productId,
                                        "unit", "L"
                                ))
                        ))))
                .andExpect(status().isCreated());

        // Direct expense (gasoline) -> does NOT touch inventory
        mockMvc.perform(post("/api/receipts/confirm")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mode", "DIRECT_EXPENSE",
                                "storeName", "Pemex Mérida",
                                "category", "Transporte",
                                "purchaseDate", "2026-12-22",
                                "totalAmount", 800.00,
                                "paidByUserId", admin.getId(),
                                "items", List.of()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.inventoryUpdatedCount").value(0));

        // Price history compares Walmart ($25) vs Chedraui ($27) -> cheapestStore = Walmart
        mockMvc.perform(get("/api/expenses/price-history/" + productId).cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cheapestStore").value("Walmart"))
                .andExpect(jsonPath("$.latestPrice").value(25.0))
                .andExpect(jsonPath("$.entries", hasSize(2)))
                .andExpect(jsonPath("$.byStore", hasSize(2)));

        // Monthly expense summary: 54 + 50 + 800 = 904
        mockMvc.perform(get("/api/expenses/summary").param("month", "2026-12").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAmount").value(904.0))
                .andExpect(jsonPath("$.receiptCount").value(3))
                .andExpect(jsonPath("$.byCategory", hasSize(2)))
                .andExpect(jsonPath("$.byStore", hasSize(3)));

        // CSV export contains UTF-8 BOM + headers + stores
        MvcResult csvRes = mockMvc.perform(get("/api/expenses/export.csv")
                        .param("month", "2026-12")
                        .cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("casahub-gastos-2026-12.csv")))
                .andReturn();
        String csv = csvRes.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).startsWith("\uFEFFID,Fecha,Tienda");
        assertThat(csv).contains("Chedraui", "Walmart", "Pemex Mérida");
    }

    @Test
    void adminAiLabListsModelsUpdatesConfigAndBenchmarksWithoutWritingToDb() throws Exception {
        mockChatContent.set("""
                {"store_name":"OXXO","purchase_date":"2026-12-25","category":"Otros","total_amount":45.00,"items":[{"raw_name":"AGUA CIEL 1L","clean_name":"Agua Ciel 1L","quantity":2,"unit_price":22.50,"subtotal":45.00,"unit":"L"}]}
                """);

        // Member is forbidden from AI Lab endpoints
        mockMvc.perform(get("/api/admin/ai/models").cookie(memberCookie))
                .andExpect(status().isForbidden());

        // Admin discovers models from local llama-server mock
        mockMvc.perform(get("/api/admin/ai/models").cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.online").value(true))
                .andExpect(jsonPath("$.models", hasSize(3)))
                .andExpect(jsonPath("$.models[0].id").value("gemma-4-12b"));

        // Admin updates active AI models live without restarting Docker
        mockMvc.perform(put("/api/admin/ai/config")
                        .cookie(adminCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "visionModel", "gemma-4-12b",
                                "agentModel", "gpt-oss-20b",
                                "visionTemperature", 0.15,
                                "visionTimeoutSec", 90
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.agentModel").value("gpt-oss-20b"))
                .andExpect(jsonPath("$.visionTimeoutSec").value(90));

        // Benchmark receipt runs extraction without writing any rows to receipts table
        mockMvc.perform(multipart("/api/admin/ai/benchmark-receipt")
                        .file(sampleTicketPng("oxxo.png"))
                        .param("model", "gemma-4-12b")
                        .cookie(adminCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.modelUsed").value("gemma-4-12b"))
                .andExpect(jsonPath("$.storeName").value("OXXO"))
                .andExpect(jsonPath("$.completionTokens").value(115))
                .andExpect(jsonPath("$.items", hasSize(1)));

        assertThat(receiptRepository.count()).isZero();
    }

    private MockMultipartFile sampleTicketPng(String name) throws Exception {
        BufferedImage img = new BufferedImage(320, 480, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, 320, 480);
        g.setColor(Color.BLACK);
        g.drawString("CHEDRAUI MERIDA", 40, 60);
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
