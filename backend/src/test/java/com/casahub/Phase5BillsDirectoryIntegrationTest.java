package com.casahub;

import com.casahub.bill.BillPaymentRepository;
import com.casahub.bill.BillRepository;
import com.casahub.directory.DirectoryContactRepository;
import com.casahub.directory.HomeAssetMaintenanceRepository;
import com.casahub.receipt.ReceiptRepository;
import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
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
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase5BillsDirectoryIntegrationTest {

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
    @Autowired private BillPaymentRepository billPaymentRepository;
    @Autowired private BillRepository billRepository;
    @Autowired private ReceiptRepository receiptRepository;
    @Autowired private HomeAssetMaintenanceRepository maintenanceRepository;
    @Autowired private DirectoryContactRepository contactRepository;

    private Cookie memberCookie;

    @BeforeEach
    void setup() throws Exception {
        pinRateLimiter.reset();
        billPaymentRepository.deleteAll();
        billRepository.deleteAll();
        receiptRepository.deleteAll();
        maintenanceRepository.deleteAll();
        contactRepository.deleteAll();

        User member = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER)
                .findFirst()
                .orElseThrow();
        memberCookie = loginAs(member.getId(), "1234");
    }

    @Test
    void bimonthlyCfePaymentAdvancesTwoMonthsCreatesLinkedReceiptAndMonitorsDac() throws Exception {
        // Create bimonthly CFE bill tracking kWh
        MvcResult createBill = mockMvc.perform(post("/api/bills")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "CFE Luz Mérida",
                                "category", "Servicios",
                                "frequency", "BIMONTHLY",
                                "dueDay", 20,
                                "nextDueDate", "2026-10-20",
                                "estimatedAmount", 3200.00,
                                "tracksKwh", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.frequency").value("BIMONTHLY"))
                .andReturn();

        long billId = objectMapper.readTree(createBill.getResponse().getContentAsString()).get("id").asLong();

        // Register first bimonthly payment (1700 kWh, $3400) -> nextDueDate advances +2 months to 2026-12-20
        MvcResult pay1 = mockMvc.perform(post("/api/bills/" + billId + "/pay")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "periodLabel", "Sep–Oct 2026",
                                "paidDate", "2026-10-18",
                                "amountPaid", 3400.00,
                                "kwhConsumed", 1700
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.bill.nextDueDate").value("2026-12-20"))
                .andExpect(jsonPath("$.linkedReceiptId").isNumber())
                .andReturn();

        long linkedReceiptId = objectMapper.readTree(pay1.getResponse().getContentAsString())
                .get("linkedReceiptId").asLong();

        // Verify linked DIRECT_EXPENSE receipt was created in /api/receipts
        mockMvc.perform(get("/api/receipts/" + linkedReceiptId).cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("DIRECT_EXPENSE"))
                .andExpect(jsonPath("$.category").value("Servicios"))
                .andExpect(jsonPath("$.totalAmount").value(3400.0));

        // Register second bimonthly payment (2100 kWh, $4200) -> nextDueDate advances +2 months to 2027-02-20
        mockMvc.perform(post("/api/bills/" + billId + "/pay")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "periodLabel", "Nov–Dic 2026",
                                "paidDate", "2026-12-18",
                                "amountPaid", 4200.00,
                                "kwhConsumed", 2100
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.bill.nextDueDate").value("2027-02-20"));

        // CFE DAC monitor: (1700 + 2100) / 4 months = 950.0 kWh/mes -> 95% of 1000 DAC limit -> DANGER_DAC
        mockMvc.perform(get("/api/bills/cfe-monitor").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dacMonthlyLimitKwh").value(1000))
                .andExpect(jsonPath("$.rollingMonthlyAvgKwh").value(950.0))
                .andExpect(jsonPath("$.percentOfDacLimit").value(95))
                .andExpect(jsonPath("$.dacStatus").value("DANGER_DAC"))
                .andExpect(jsonPath("$.avgCostPerKwh").value(2.0))
                .andExpect(jsonPath("$.history", hasSize(2)));
    }

    @Test
    void directoryContactsAndMaintenanceCompleteRecalculateNextServiceDate() throws Exception {
        // Create AC technician contact
        MvcResult contactRes = mockMvc.perform(post("/api/directory/contacts")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Climas del Sureste",
                                "serviceType", "AC_TECH",
                                "phone", "9991234567",
                                "whatsapp", "9991234567",
                                "accountNumber", "CLI-402",
                                "favorite", false
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long contactId = objectMapper.readTree(contactRes.getResponse().getContentAsString()).get("id").asLong();

        // Toggle favorite
        mockMvc.perform(patch("/api/directory/contacts/" + contactId + "/favorite").cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favorite").value(true));

        // Filter favorites + AC_TECH
        mockMvc.perform(get("/api/directory/contacts")
                        .param("serviceType", "AC_TECH")
                        .param("favoriteOnly", "true")
                        .cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name").value("Climas del Sureste"));

        // Create overdue AC maintenance (interval 6 months)
        MvcResult maintRes = mockMvc.perform(post("/api/directory/maintenance")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Minisplit Sala Inverter",
                                "category", "AC",
                                "intervalMonths", 6,
                                "nextServiceDate", "2026-12-01",
                                "warrantyExpiry", "2028-06-01",
                                "contactId", contactId
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OVERDUE"))
                .andExpect(jsonPath("$.warrantyActive").value(true))
                .andExpect(jsonPath("$.contactName").value("Climas del Sureste"))
                .andReturn();
        long maintId = objectMapper.readTree(maintRes.getResponse().getContentAsString()).get("id").asLong();

        // Mark completed on 2026-12-26 -> nextServiceDate must recalculate to 2027-06-26 (OK)
        mockMvc.perform(post("/api/directory/maintenance/" + maintId + "/complete")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "serviceDate", "2026-12-26",
                                "notes", "Lavado completo y revisión de gas"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastServiceDate").value("2026-12-26"))
                .andExpect(jsonPath("$.nextServiceDate").value("2027-06-26"))
                .andExpect(jsonPath("$.status").value("OK"));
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
