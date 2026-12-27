package com.casahub.admin;

import com.casahub.CasaHubApplication;
import com.casahub.ai.LocalAiService;
import com.casahub.bill.BillDtos;
import com.casahub.bill.BillService;
import com.casahub.calendar.CalendarDtos;
import com.casahub.calendar.CalendarService;
import com.casahub.common.AppSettingService;
import com.casahub.directory.DirectoryDtos;
import com.casahub.directory.DirectoryService;
import com.casahub.inventory.InventoryDtos;
import com.casahub.inventory.InventoryService;
import com.casahub.meal.MealDtos;
import com.casahub.meal.MealService;
import com.casahub.receipt.ReceiptDtos;
import com.casahub.receipt.ReceiptService;
import com.casahub.security.UserPrincipal;
import com.casahub.task.TaskCycleService;
import com.casahub.task.TaskDtos;
import com.casahub.task.TaskService;
import com.casahub.task.TaskStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private static final ZoneId MERIDA = ZoneId.of(CasaHubApplication.APP_TIMEZONE);

    private final TaskService taskService;
    private final TaskCycleService taskCycleService;
    private final InventoryService inventoryService;
    private final BillService billService;
    private final DirectoryService directoryService;
    private final CalendarService calendarService;
    private final MealService mealService;
    private final ReceiptService receiptService;
    private final LocalAiService localAiService;
    private final AppSettingService settingService;

    public DashboardController(
            TaskService taskService,
            TaskCycleService taskCycleService,
            InventoryService inventoryService,
            BillService billService,
            DirectoryService directoryService,
            CalendarService calendarService,
            MealService mealService,
            ReceiptService receiptService,
            LocalAiService localAiService,
            AppSettingService settingService
    ) {
        this.taskService = taskService;
        this.taskCycleService = taskCycleService;
        this.inventoryService = inventoryService;
        this.billService = billService;
        this.directoryService = directoryService;
        this.calendarService = calendarService;
        this.mealService = mealService;
        this.receiptService = receiptService;
        this.localAiService = localAiService;
        this.settingService = settingService;
    }

    public record DashboardTodayResponse(
            LocalDate today,
            boolean sleepEnabled,
            String sleepStart,
            String sleepEnd,
            String activeAgentModel,
            TaskDtos.CutoffInfoResponse cutoffInfo,
            List<TaskDtos.TaskResponse> myPendingTasks,
            InventoryDtos.InventorySummaryResponse inventorySummary,
            List<InventoryDtos.ProductResponse> expiringProducts,
            List<BillDtos.BillResponse> upcomingBills,
            BillDtos.CfeMonitorResponse cfeMonitor,
            List<DirectoryDtos.MaintenanceResponse> upcomingMaintenance,
            List<CalendarDtos.FeedItem> todayAgenda,
            MealDtos.DayPlanResponse todayMenu,
            ReceiptDtos.ExpenseSummaryResponse monthExpenses
    ) {}

    @GetMapping("/today")
    public DashboardTodayResponse getToday(@AuthenticationPrincipal UserPrincipal principal) {
        LocalDate today = LocalDate.now(MERIDA);
        Long userId = principal.getId();

        var cutoff = taskCycleService.getCutoffInfo();
        var myTasks = taskService.listActiveTasks(userId).stream()
                .filter(t -> t.status() != TaskStatus.DONE)
                .limit(8)
                .toList();

        var invSummary = inventoryService.getSummary();
        var expiring = inventoryService.list(null, null, null, null, 7).stream()
                .limit(6)
                .toList();

        var upcomingBills = billService.listAll().stream()
                .filter(b -> b.active() && ("OVERDUE".equals(b.status()) || "DUE_SOON".equals(b.status())))
                .limit(5)
                .toList();
        var cfeMonitor = billService.getCfeMonitor();

        var upcomingMaint = directoryService.listMaintenance().stream()
                .filter(m -> "OVERDUE".equals(m.status()) || "DUE_SOON".equals(m.status()))
                .limit(5)
                .toList();

        var todayAgenda = calendarService.getFeed(today, today, "schedules,events,bills,task_cutoffs,maintenance", null);

        var weekMenu = mealService.getWeekPlan(today);
        MealDtos.DayPlanResponse todayMenu = weekMenu.days().stream()
                .filter(d -> today.equals(d.date()))
                .findFirst()
                .orElse(new MealDtos.DayPlanResponse(today, null, null, null));

        var monthExpenses = receiptService.getExpenseSummary(YearMonth.from(today));

        String rawSleepEnabled = settingService.getString("sleep_enabled", "true");
        boolean sleepEnabled = !"false".equalsIgnoreCase(rawSleepEnabled) && !"0".equals(rawSleepEnabled);

        return new DashboardTodayResponse(
                today,
                sleepEnabled,
                settingService.getString("sleep_start", "00:00"),
                settingService.getString("sleep_end", "08:00"),
                localAiService.getConfig().agentModel(),
                cutoff,
                myTasks,
                invSummary,
                expiring,
                upcomingBills,
                cfeMonitor,
                upcomingMaint,
                todayAgenda,
                todayMenu,
                monthExpenses
        );
    }
}
