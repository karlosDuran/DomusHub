package com.casahub;

import com.casahub.inventory.InventoryLogRepository;
import com.casahub.inventory.ProductRepository;
import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import com.casahub.shopping.ShoppingListItemRepository;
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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase3InventoryIntegrationTest {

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
    @Autowired private ProductRepository productRepository;
    @Autowired private InventoryLogRepository logRepository;
    @Autowired private ShoppingListItemRepository shoppingRepository;

    private Cookie memberCookie;

    @BeforeEach
    void setup() throws Exception {
        pinRateLimiter.reset();
        shoppingRepository.deleteAll();
        logRepository.deleteAll();
        productRepository.deleteAll();

        User member = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER)
                .findFirst()
                .orElseThrow();
        memberCookie = loginAs(member.getId(), "1234");
    }

    @Test
    void adjustLogsMovementAndTriggersAutoShoppingWithoutDuplicates() throws Exception {
        // Create product with quantity=3, minStock=2 (not low stock yet)
        MvcResult created = mockMvc.perform(post("/api/inventory")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Leche entera Lala 1L",
                                "category", "DESPENSA",
                                "location", "REFRI",
                                "quantity", 3,
                                "unit", "L",
                                "minStock", 2
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.lowStock").value(false))
                .andReturn();

        long productId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        // Shopping list is initially empty
        mockMvc.perform(get("/api/shopping").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        // Subtract 1 -> quantity becomes 2 (<= minStock 2) -> writes log and auto-adds to shopping list
        mockMvc.perform(post("/api/inventory/" + productId + "/adjust")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "delta", -1,
                                "source", "BARCODE",
                                "note", "Desayuno"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.product.quantity").value(2.0))
                .andExpect(jsonPath("$.product.lowStock").value(true))
                .andExpect(jsonPath("$.addedToShoppingList").value(true))
                .andExpect(jsonPath("$.log.delta").value(-1.0))
                .andExpect(jsonPath("$.log.source").value("BARCODE"));

        // Subtract 1 again -> quantity becomes 1 -> must NOT create a duplicate active shopping item
        mockMvc.perform(post("/api/inventory/" + productId + "/adjust")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "delta", -1,
                                "source", "MANUAL"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.product.quantity").value(1.0))
                .andExpect(jsonPath("$.addedToShoppingList").value(false));

        mockMvc.perform(get("/api/shopping").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].productId").value(productId))
                .andExpect(jsonPath("$[0].source").value("AUTO_LOW_STOCK"));

        // Logs endpoint returns initial + 2 adjustments = 3 entries
        mockMvc.perform(get("/api/inventory/" + productId + "/logs").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)));
    }

    @Test
    void barcodeLookupIsInstantAndRejectsDuplicates() throws Exception {
        String ean = "7501055300075";

        mockMvc.perform(post("/api/inventory")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Cloro Cloralex 2L",
                                "category", "LIMPIEZA",
                                "location", "BODEGA",
                                "quantity", 2,
                                "unit", "L",
                                "minStock", 1,
                                "barcode", ean
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.barcode").value(ean));

        // Lookup by barcode finds exact product
        mockMvc.perform(get("/api/inventory/by-barcode/" + ean).cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Cloro Cloralex 2L"))
                .andExpect(jsonPath("$.location").value("BODEGA"));

        // Unknown barcode returns 404
        mockMvc.perform(get("/api/inventory/by-barcode/0000000000000").cookie(memberCookie))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // Duplicate barcode rejected with 400 BARCODE_DUPLICATE
        mockMvc.perform(post("/api/inventory")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Otro cloro",
                                "category", "LIMPIEZA",
                                "location", "BODEGA",
                                "quantity", 1,
                                "unit", "L",
                                "minStock", 1,
                                "barcode", ean
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BARCODE_DUPLICATE"));
    }

    @Test
    void combinedFiltersAndExpiryTrafficLightWorkAccurately() throws Exception {
        LocalDate today = LocalDate.now(ZoneId.of("America/Merida"));

        // Expired yogurt in REFRI
        mockMvc.perform(post("/api/inventory")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Yogurt griego",
                                "category", "DESPENSA",
                                "location", "REFRI",
                                "quantity", 1,
                                "unit", "pzas",
                                "minStock", 1,
                                "expiryDate", today.minusDays(1).toString()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.expiryStatus").value("EXPIRED"));

        // Expiring in 4 days in REFRI
        mockMvc.perform(post("/api/inventory")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Jamón de pavo",
                                "category", "DESPENSA",
                                "location", "REFRI",
                                "quantity", 2,
                                "unit", "paq",
                                "minStock", 1,
                                "expiryDate", today.plusDays(4).toString()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.expiryStatus").value("EXPIRING_SOON"));

        // Long shelf life rice in ALACENA
        mockMvc.perform(post("/api/inventory")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Arroz Morelos",
                                "category", "DESPENSA",
                                "location", "ALACENA",
                                "quantity", 5,
                                "unit", "kg",
                                "minStock", 1,
                                "expiryDate", today.plusDays(180).toString()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.expiryStatus").value("OK"));

        // Expiring within 7 days returns expired + 4-day items (2)
        mockMvc.perform(get("/api/inventory")
                        .param("expiringWithinDays", "7")
                        .cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)));

        // Location=ALACENA & search=arroz returns 1
        mockMvc.perform(get("/api/inventory")
                        .param("location", "ALACENA")
                        .param("search", "arroz")
                        .cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name").value("Arroz Morelos"));

        // Summary reports exact counts
        mockMvc.perform(get("/api/inventory/summary").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalProducts").value(3))
                .andExpect(jsonPath("$.lowStockCount").value(1))
                .andExpect(jsonPath("$.expiredCount").value(1))
                .andExpect(jsonPath("$.expiringWithin7DaysCount").value(1));
    }

    @Test
    void shoppingCheckoutUpdatesLinkedInventoryAndClearsCheckedItems() throws Exception {
        // Create product with qty=1, minStock=2 (auto-creates shopping item with qty=1)
        MvcResult prodRes = mockMvc.perform(post("/api/inventory")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Huevo blanco 30 pzas",
                                "category", "DESPENSA",
                                "location", "REFRI",
                                "quantity", 1,
                                "unit", "paq",
                                "minStock", 2
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long productId = objectMapper.readTree(prodRes.getResponse().getContentAsString()).get("id").asLong();

        // Add one manual unchecked item (not linked to product)
        mockMvc.perform(post("/api/shopping")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Cilantro fresco",
                                "quantity", 2,
                                "unit", "pzas",
                                "category", "DESPENSA"
                        ))))
                .andExpect(status().isCreated());

        // Find the auto-generated linked shopping item and check it idempotently
        MvcResult listRes = mockMvc.perform(get("/api/shopping").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andReturn();
        JsonNode items = objectMapper.readTree(listRes.getResponse().getContentAsString());
        long linkedItemId = -1;
        for (JsonNode n : items) {
            if (!n.get("productId").isNull() && n.get("productId").asLong() == productId) {
                linkedItemId = n.get("id").asLong();
            }
        }
        assertThat(linkedItemId).isPositive();

        // Update qty to 2 and mark checked=true
        mockMvc.perform(put("/api/shopping/" + linkedItemId)
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Huevo blanco 30 pzas",
                                "quantity", 2,
                                "unit", "paq",
                                "category", "DESPENSA"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/shopping/" + linkedItemId + "/toggle")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("checked", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checked").value(true));

        // Checkout checked items with addToInventory=true
        mockMvc.perform(post("/api/shopping/checkout-checked")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("addToInventory", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checkedOutCount").value(1))
                .andExpect(jsonPath("$.inventoryUpdatedCount").value(1));

        // Product quantity is now 1 + 2 = 3, with SHOPPING log entry
        mockMvc.perform(get("/api/inventory/" + productId).cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quantity").value(3.0))
                .andExpect(jsonPath("$.lowStock").value(false));

        mockMvc.perform(get("/api/inventory/" + productId + "/logs").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].source").value("SHOPPING"))
                .andExpect(jsonPath("$[0].delta").value(2.0));

        // Only the unchecked manual item remains in shopping list
        mockMvc.perform(get("/api/shopping").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name").value("Cilantro fresco"));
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
