package com.casahub;

import com.casahub.bill.Bill;
import com.casahub.bill.BillFrequency;
import com.casahub.bill.BillRepository;
import com.casahub.calendar.CalendarEventRepository;
import com.casahub.calendar.CalendarScheduleRepository;
import com.casahub.directory.AssetCategory;
import com.casahub.directory.HomeAssetMaintenance;
import com.casahub.directory.HomeAssetMaintenanceRepository;
import com.casahub.inventory.Product;
import com.casahub.inventory.ProductCategory;
import com.casahub.inventory.ProductLocation;
import com.casahub.inventory.ProductRepository;
import com.casahub.meal.MealPlanRepository;
import com.casahub.meal.RecipeIngredientRepository;
import com.casahub.meal.RecipeRepository;
import com.casahub.security.PinRateLimiter;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.security.UserRole;
import com.casahub.shopping.ShoppingItemSource;
import com.casahub.shopping.ShoppingListItem;
import com.casahub.shopping.ShoppingListItemRepository;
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

import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase6CalendarMealsIntegrationTest {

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
    @Autowired private CalendarScheduleRepository scheduleRepository;
    @Autowired private CalendarEventRepository eventRepository;
    @Autowired private BillRepository billRepository;
    @Autowired private HomeAssetMaintenanceRepository maintenanceRepository;
    @Autowired private MealPlanRepository mealPlanRepository;
    @Autowired private RecipeIngredientRepository recipeIngredientRepository;
    @Autowired private RecipeRepository recipeRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ShoppingListItemRepository shoppingRepository;

    private Cookie memberCookie;
    private User member1;
    private User member2;

    @BeforeEach
    void setup() throws Exception {
        pinRateLimiter.reset();
        mealPlanRepository.deleteAll();
        recipeIngredientRepository.deleteAll();
        recipeRepository.deleteAll();
        shoppingRepository.deleteAll();
        productRepository.deleteAll();
        scheduleRepository.deleteAll();
        eventRepository.deleteAll();
        billRepository.deleteAll();
        maintenanceRepository.deleteAll();

        List<User> members = userRepository.findAllByOrderByIdAsc().stream()
                .filter(u -> u.getRole() == UserRole.MEMBER)
                .toList();
        member1 = members.get(0);
        member2 = members.get(1);
        memberCookie = loginAs(member1.getId(), "1234");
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
    void scheduleExpansionRespectsVacationPauseAndMultiLayerFeed() throws Exception {
        // Fixed schedule Mon/Wed/Fri (1,3,5) for member1
        MvcResult schedRes = mockMvc.perform(post("/api/calendar/schedules")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", member1.getId(),
                                "title", "Preparatoria",
                                "category", "SCHOOL",
                                "daysOfWeek", List.of(1, 3, 5),
                                "startTime", "07:30",
                                "endTime", "13:30",
                                "location", "Mérida Norte"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.paused").value(false))
                .andReturn();
        long scheduleId = objectMapper.readTree(schedRes.getResponse().getContentAsString()).get("id").asLong();

        // Family event on Monday 2026-05-04 18:00-20:00 America/Merida (-06:00)
        mockMvc.perform(post("/api/calendar/events")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Cena en casa de la abuela",
                                "category", "FAMILY",
                                "startAt", "2026-05-04T18:00:00-06:00",
                                "endAt", "2026-05-04T20:00:00-06:00",
                                "allFamily", true,
                                "location", "Centro"
                        ))))
                .andExpect(status().isCreated());

        // Bill due Tuesday 2026-05-05
        Bill bill = new Bill();
        bill.setName("Internet Fibra");
        bill.setCategory("Servicios");
        bill.setFrequency(BillFrequency.MONTHLY);
        bill.setDueDay(5);
        bill.setNextDueDate(LocalDate.of(2026, 5, 5));
        bill.setEstimatedAmount(new BigDecimal("650.00"));
        billRepository.save(bill);

        // Maintenance due Wednesday 2026-05-06
        HomeAssetMaintenance ac = new HomeAssetMaintenance();
        ac.setName("Minisplit Sala");
        ac.setCategory(AssetCategory.AC);
        ac.setIntervalMonths(6);
        ac.setNextServiceDate(LocalDate.of(2026, 5, 6));
        maintenanceRepository.save(ac);

        // Full week feed Mon 2026-05-04 .. Sun 2026-05-10
        mockMvc.perform(get("/api/calendar/feed")
                        .cookie(memberCookie)
                        .param("start", "2026-05-04")
                        .param("end", "2026-05-10")
                        .param("layers", "schedules,events,bills,maintenance"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(6)))
                .andExpect(jsonPath("$[?(@.layer=='schedules')]", hasSize(3)))
                .andExpect(jsonPath("$[?(@.layer=='events')]", hasSize(1)))
                .andExpect(jsonPath("$[?(@.layer=='bills')]", hasSize(1)))
                .andExpect(jsonPath("$[?(@.layer=='maintenance')]", hasSize(1)));

        // Pause schedule for vacations -> 0 schedule projections
        mockMvc.perform(patch("/api/calendar/schedules/" + scheduleId + "/toggle-pause")
                        .cookie(memberCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paused").value(true));

        mockMvc.perform(get("/api/calendar/feed")
                        .cookie(memberCookie)
                        .param("start", "2026-05-04")
                        .param("end", "2026-05-10")
                        .param("layers", "schedules,events,bills,maintenance"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[?(@.layer=='schedules')]", hasSize(0)));
    }

    @Test
    void freeSlotsComputesCommonWindowsAcrossSelectedMembers() throws Exception {
        // Member1 busy 08:00-12:00 on Mondays
        mockMvc.perform(post("/api/calendar/schedules")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", member1.getId(),
                                "title", "Clases",
                                "category", "SCHOOL",
                                "daysOfWeek", List.of(1),
                                "startTime", "08:00",
                                "endTime", "12:00"
                        ))))
                .andExpect(status().isCreated());

        // Member2 busy 11:00-14:00 on Mondays (overlaps with Member1 -> merged 08:00-14:00)
        mockMvc.perform(post("/api/calendar/schedules")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", member2.getId(),
                                "title", "Trabajo",
                                "category", "WORK",
                                "daysOfWeek", List.of(1),
                                "startTime", "11:00",
                                "endTime", "14:00"
                        ))))
                .andExpect(status().isCreated());

        // Family event 17:00-19:00 on Monday 2026-05-04
        mockMvc.perform(post("/api/calendar/events")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Visita médica",
                                "category", "MEDICAL",
                                "startAt", "2026-05-04T17:00:00-06:00",
                                "endAt", "2026-05-04T19:00:00-06:00",
                                "allFamily", true
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/calendar/free-slots")
                        .cookie(memberCookie)
                        .param("date", "2026-05-04")
                        .param("userIds", member1.getId() + "," + member2.getId())
                        .param("minMinutes", "60")
                        .param("windowStart", "08:00")
                        .param("windowEnd", "22:00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.busyBlocksCount").value(2))
                .andExpect(jsonPath("$.slots", hasSize(2)))
                .andExpect(jsonPath("$.slots[0].startTime").value("14:00"))
                .andExpect(jsonPath("$.slots[0].endTime").value("17:00"))
                .andExpect(jsonPath("$.slots[0].durationMinutes").value(180))
                .andExpect(jsonPath("$.slots[1].startTime").value("19:00"))
                .andExpect(jsonPath("$.slots[1].endTime").value("22:00"))
                .andExpect(jsonPath("$.slots[1].durationMinutes").value(180));
    }

    @Test
    void recipesCookableFlagAndWeeklyMealSyncShoppingWithoutDuplicates() throws Exception {
        Product pollo = new Product();
        pollo.setName("Pechuga de Pollo");
        pollo.setCategory(ProductCategory.DESPENSA);
        pollo.setLocation(ProductLocation.REFRI);
        pollo.setQuantity(new BigDecimal("1.00"));
        pollo.setMinStock(new BigDecimal("1.00"));
        pollo.setUnit("kg");
        pollo = productRepository.save(pollo);

        Product arroz = new Product();
        arroz.setName("Arroz");
        arroz.setCategory(ProductCategory.DESPENSA);
        arroz.setLocation(ProductLocation.ALACENA);
        arroz.setQuantity(new BigDecimal("5.00"));
        arroz.setMinStock(new BigDecimal("1.00"));
        arroz.setUnit("kg");
        arroz = productRepository.save(arroz);

        // Recipe 1: Cookable right now (needs 1 kg Arroz, have 5 kg)
        mockMvc.perform(post("/api/recipes")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Arroz Blanco Familiar",
                                "servings", 7,
                                "prepMinutes", 25,
                                "ingredients", List.of(Map.of(
                                        "productId", arroz.getId(),
                                        "name", "Arroz",
                                        "quantity", 1.0,
                                        "unit", "kg"
                                ))
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.canCookNow").value(true));

        // Recipe 2: Needs 2 kg Pollo (only 1 kg in stock) + 1 kg Arroz + 3 Limones (unlinked)
        MvcResult r2Res = mockMvc.perform(post("/api/recipes")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Pollo al Limón con Arroz",
                                "servings", 7,
                                "prepMinutes", 45,
                                "ingredients", List.of(
                                        Map.of("productId", pollo.getId(), "name", "Pechuga de Pollo", "quantity", 2.0, "unit", "kg"),
                                        Map.of("productId", arroz.getId(), "name", "Arroz", "quantity", 1.0, "unit", "kg"),
                                        Map.of("name", "Limón", "quantity", 3.0, "unit", "pzas")
                                )
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.canCookNow").value(false))
                .andExpect(jsonPath("$.missingIngredientsCount").value(1))
                .andReturn();
        long polloRecipeId = objectMapper.readTree(r2Res.getResponse().getContentAsString()).get("id").asLong();

        // Filter cookableOnly=true returns only Arroz Blanco Familiar
        mockMvc.perform(get("/api/recipes")
                        .cookie(memberCookie)
                        .param("cookableOnly", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name").value("Arroz Blanco Familiar"));

        // Plan Pollo al Limón twice in the week of 2026-05-04 -> total Pollo needed = 4 kg (stock 1 -> missing 3 kg),
        // Arroz needed = 2 kg (stock 5 -> missing 0), Limón needed = 6 pzas (unlinked -> missing 6)
        mockMvc.perform(put("/api/meals/week/2026-05-04")
                        .cookie(memberCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "slots", List.of(
                                        Map.of(
                                                "planDate", "2026-05-04",
                                                "mealType", "LUNCH",
                                                "recipeId", polloRecipeId,
                                                "cookUserId", member1.getId(),
                                                "servings", 7
                                        ),
                                        Map.of(
                                                "planDate", "2026-05-06",
                                                "mealType", "DINNER",
                                                "recipeId", polloRecipeId,
                                                "cookUserId", member2.getId(),
                                                "servings", 7
                                        )
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mondayDate").value("2026-05-04"))
                .andExpect(jsonPath("$.days[0].lunch.recipeName").value("Pollo al Limón con Arroz"))
                .andExpect(jsonPath("$.days[2].dinner.cook.id").value(member2.getId()));

        // Preview sync (apply=false) does NOT mutate shopping list
        mockMvc.perform(post("/api/meals/week/2026-05-04/sync-shopping")
                        .cookie(memberCookie)
                        .param("apply", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applied").value(false))
                .andExpect(jsonPath("$.plannedRecipesCount").value(2))
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].name").value("Pechuga de Pollo"))
                .andExpect(jsonPath("$.items[0].missingQuantity").value(3.0))
                .andExpect(jsonPath("$.items[1].name").value("Limón"))
                .andExpect(jsonPath("$.items[1].missingQuantity").value(6.0));

        assertThat(shoppingRepository.count()).isZero();

        // Apply sync (apply=true) inserts 2 MEAL_PLAN items
        mockMvc.perform(post("/api/meals/week/2026-05-04/sync-shopping")
                        .cookie(memberCookie)
                        .param("apply", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applied").value(true))
                .andExpect(jsonPath("$.addedCount").value(2));

        List<ShoppingListItem> items = shoppingRepository.findAll();
        assertThat(items).hasSize(2);
        assertThat(items).allMatch(i -> i.getSource() == ShoppingItemSource.MEAL_PLAN);

        // Re-running sync (apply=true) is idempotent: 0 added, 2 already in list, no duplicates!
        mockMvc.perform(post("/api/meals/week/2026-05-04/sync-shopping")
                        .cookie(memberCookie)
                        .param("apply", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.addedCount").value(0))
                .andExpect(jsonPath("$.alreadyInListCount").value(2));

        assertThat(shoppingRepository.count()).isEqualTo(2);
    }
}
