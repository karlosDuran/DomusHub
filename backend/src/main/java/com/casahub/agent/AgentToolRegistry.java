package com.casahub.agent;

import com.casahub.CasaHubApplication;
import com.casahub.bill.BillService;
import com.casahub.calendar.CalendarDtos;
import com.casahub.calendar.CalendarService;
import com.casahub.calendar.EventCategory;
import com.casahub.common.BusinessRuleException;
import com.casahub.directory.DirectoryService;
import com.casahub.directory.ServiceType;
import com.casahub.inventory.*;
import com.casahub.meal.MealService;
import com.casahub.receipt.ReceiptService;
import com.casahub.shopping.ShoppingDtos;
import com.casahub.shopping.ShoppingItemSource;
import com.casahub.shopping.ShoppingService;
import com.casahub.task.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

@Component
public class AgentToolRegistry {

    private static final ZoneId MERIDA = ZoneId.of(CasaHubApplication.APP_TIMEZONE);

    private final TaskService taskService;
    private final TaskCycleService taskCycleService;
    private final InventoryService inventoryService;
    private final ShoppingService shoppingService;
    private final ReceiptService receiptService;
    private final BillService billService;
    private final DirectoryService directoryService;
    private final CalendarService calendarService;
    private final MealService mealService;
    private final AgentPendingActionRepository actionRepository;
    private final ObjectMapper objectMapper;

    public AgentToolRegistry(
            TaskService taskService,
            TaskCycleService taskCycleService,
            InventoryService inventoryService,
            ShoppingService shoppingService,
            ReceiptService receiptService,
            BillService billService,
            DirectoryService directoryService,
            CalendarService calendarService,
            MealService mealService,
            AgentPendingActionRepository actionRepository,
            ObjectMapper objectMapper
    ) {
        this.taskService = taskService;
        this.taskCycleService = taskCycleService;
        this.inventoryService = inventoryService;
        this.shoppingService = shoppingService;
        this.receiptService = receiptService;
        this.billService = billService;
        this.directoryService = directoryService;
        this.calendarService = calendarService;
        this.mealService = mealService;
        this.actionRepository = actionRepository;
        this.objectMapper = objectMapper;
    }

    public record ToolExecutionResult(String jsonOutput, AgentPendingAction createdAction) {}

    public List<Map<String, Object>> getOpenAiToolDefinitions() {
        List<Map<String, Object>> tools = new ArrayList<>();

        // ---- Read-Only Tools ----
        tools.add(tool("get_tasks_summary",
                "Consulta tareas pendientes en el tablero Kanban y la fecha/hora del próximo corte semanal.",
                Map.of("assignedToMeOnly", prop("boolean", "Si es true, filtra solo tareas asignadas al usuario actual.")),
                List.of()));

        tools.add(tool("query_expenses",
                "Consulta gastos reales del mes (totales, por categoría, por tienda y por persona que pagó).",
                Map.of("month", prop("string", "Mes en formato YYYY-MM. Si se omite, usa el mes actual.")),
                List.of()));

        tools.add(tool("query_inventory",
                "Consulta el inventario de la casa: productos en stock, stock bajo o próximos a caducar.",
                Map.of(
                        "search", prop("string", "Texto opcional para buscar producto por nombre."),
                        "lowStockOnly", prop("boolean", "Si es true, muestra solo productos con stock bajo."),
                        "expiringWithinDays", prop("integer", "Días hacia adelante para filtrar próximos a caducar (ej. 7).")
                ),
                List.of()));

        tools.add(tool("get_shopping_list",
                "Obtiene los artículos pendientes en la Lista de Compras.",
                Map.of(),
                List.of()));

        tools.add(tool("get_upcoming_bills_and_cfe",
                "Consulta recibos fijos próximos o vencidos y el estado actual del Monitor CFE Yucatán (kWh y semáforo DAC).",
                Map.of(),
                List.of()));

        tools.add(tool("get_calendar_agenda",
                "Consulta horarios fijos, salidas, recibos y mantenimientos en el calendario familiar para un rango de fechas.",
                Map.of(
                        "startDate", prop("string", "Fecha inicio YYYY-MM-DD (default hoy)."),
                        "endDate", prop("string", "Fecha fin YYYY-MM-DD (default igual a startDate)."),
                        "onlyMe", prop("boolean", "Si es true, filtra por el usuario actual.")
                ),
                List.of()));

        tools.add(tool("find_free_family_time",
                "Busca ventanas de tiempo libre en común para la familia en una fecha específica.",
                Map.of(
                        "date", prop("string", "Fecha YYYY-MM-DD (default hoy)."),
                        "minMinutes", prop("integer", "Duración mínima en minutos (default 60).")
                ),
                List.of()));

        tools.add(tool("search_directory",
                "Busca teléfonos, WhatsApp y números de cuenta en el Directorio de Casa (gas, agua, plomero, climas, etc.).",
                Map.of(
                        "search", prop("string", "Nombre o servicio a buscar (ej. gas, agua, clima)."),
                        "serviceType", prop("string", "Opcional: GAS, WATER, PLUMBER, AC_TECH, ELECTRICIAN, FUMIGATOR, MECHANIC, OTHER.")
                ),
                List.of()));

        tools.add(tool("get_weekly_menu_and_available_ingredients",
                "Consulta el menú semanal actual, qué recetas se pueden cocinar con el stock actual y qué productos están por caducar pronto.",
                Map.of(),
                List.of()));

        // ---- Controlled Write Proposal Tools (NEVER mutate without user confirmation) ----
        tools.add(tool("propose_inventory_adjust",
                "Propone sumar o restar cantidad de un producto existente en inventario (requiere confirmación del usuario).",
                Map.of(
                        "productName", prop("string", "Nombre del producto a ajustar (ej. Leche)."),
                        "productId", prop("integer", "ID del producto si se conoce."),
                        "delta", prop("number", "Cambio en cantidad (negativo para descontar, positivo para sumar; ej. -1)."),
                        "note", prop("string", "Nota breve del motivo.")
                ),
                List.of("productName", "delta")));

        tools.add(tool("propose_add_shopping_item",
                "Propone agregar un artículo a la Lista de Compras (requiere confirmación del usuario).",
                Map.of(
                        "name", prop("string", "Nombre del artículo (ej. Huevos)."),
                        "quantity", prop("number", "Cantidad a comprar (default 1)."),
                        "unit", prop("string", "Unidad: pzas, kg, g, L, ml, paq (default pzas)."),
                        "category", prop("string", "Categoría: DESPENSA, LIMPIEZA, HIGIENE, CASA, OTROS.")
                ),
                List.of("name")));

        tools.add(tool("propose_task_status_change",
                "Propone cambiar el estado de una tarea del tablero Kanban (requiere confirmación; si la tarea exige foto obligatoria se bloqueará hasta subir evidencia).",
                Map.of(
                        "taskId", prop("integer", "ID de la tarea si se conoce."),
                        "taskTitle", prop("string", "Título aproximado de la tarea si no se conoce el ID."),
                        "newStatus", prop("string", "Nuevo estado: TODO, IN_PROGRESS o DONE.")
                ),
                List.of("newStatus")));

        tools.add(tool("propose_calendar_event",
                "Propone crear un evento o salida en el Calendario Familiar (requiere confirmación del usuario).",
                Map.of(
                        "title", prop("string", "Título del evento (ej. Cena familiar)."),
                        "date", prop("string", "Fecha YYYY-MM-DD."),
                        "startTime", prop("string", "Hora inicio HH:mm en formato 24h (ej. 20:00)."),
                        "endTime", prop("string", "Hora fin HH:mm en formato 24h (ej. 22:00)."),
                        "allDay", prop("boolean", "true si dura todo el día."),
                        "location", prop("string", "Lugar opcional."),
                        "allFamily", prop("boolean", "true si aplica a toda la familia (default true)."),
                        "notes", prop("string", "Notas opcionales.")
                ),
                List.of("title", "date")));

        return tools;
    }

    public ToolExecutionResult executeTool(
            String toolName,
            String argumentsJson,
            Long conversationId,
            Long actorUserId
    ) {
        JsonNode args;
        try {
            args = (argumentsJson == null || argumentsJson.isBlank())
                    ? objectMapper.createObjectNode()
                    : objectMapper.readTree(argumentsJson);
        } catch (Exception e) {
            args = objectMapper.createObjectNode();
        }

        try {
            return switch (toolName) {
                case "get_tasks_summary" -> readTasksSummary(args, actorUserId);
                case "query_expenses" -> readExpenses(args);
                case "query_inventory" -> readInventory(args);
                case "get_shopping_list" -> readShoppingList();
                case "get_upcoming_bills_and_cfe" -> readBillsAndCfe();
                case "get_calendar_agenda" -> readCalendarAgenda(args, actorUserId);
                case "find_free_family_time" -> readFreeFamilyTime(args);
                case "search_directory" -> readDirectory(args);
                case "get_weekly_menu_and_available_ingredients" -> readMenuAndIngredients();
                case "propose_inventory_adjust" -> proposeInventoryAdjust(args, conversationId, actorUserId);
                case "propose_add_shopping_item" -> proposeAddShoppingItem(args, conversationId, actorUserId);
                case "propose_task_status_change" -> proposeTaskStatusChange(args, conversationId, actorUserId);
                case "propose_calendar_event" -> proposeCalendarEvent(args, conversationId, actorUserId);
                default -> new ToolExecutionResult(
                        toJson(Map.of("error", "Herramienta no reconocida: " + toolName)), null);
            };
        } catch (Exception ex) {
            return new ToolExecutionResult(
                    toJson(Map.of("error", ex.getMessage() != null ? ex.getMessage() : "Error ejecutando herramienta.")),
                    null
            );
        }
    }

    // ---- Read Tool Implementations ----

    private ToolExecutionResult readTasksSummary(JsonNode args, Long actorUserId) {
        boolean onlyMe = args.path("assignedToMeOnly").asBoolean(false);
        List<TaskDtos.TaskResponse> all = taskService.listActiveTasks(onlyMe ? actorUserId : null);
        List<Map<String, Object>> compact = all.stream()
                .filter(t -> t.status() != TaskStatus.DONE)
                .limit(25)
                .map(t -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", t.id());
                    m.put("title", t.title());
                    m.put("status", t.status().name());
                    m.put("priority", t.priority().name());
                    m.put("assignee", t.assignee() != null ? t.assignee().name() : "Sin asignar");
                    m.put("requirePhoto", t.requirePhoto());
                    m.put("photoCount", t.photoCount());
                    m.put("dueDate", t.dueDate() != null ? t.dueDate().toString() : null);
                    return m;
                })
                .toList();
        var cutoff = taskCycleService.getCutoffInfo();
        return new ToolExecutionResult(toJson(Map.of(
                "pendingCount", compact.size(),
                "tasks", compact,
                "cutoffInfo", cutoff
        )), null);
    }

    private ToolExecutionResult readExpenses(JsonNode args) {
        String monthStr = args.path("month").asText("").trim();
        YearMonth ym = YearMonth.now(MERIDA);
        if (!monthStr.isBlank()) {
            try {
                ym = YearMonth.parse(monthStr);
            } catch (Exception ignored) {
            }
        }
        return new ToolExecutionResult(toJson(receiptService.getExpenseSummary(ym)), null);
    }

    private ToolExecutionResult readInventory(JsonNode args) {
        String search = textOrNull(args, "search");
        Boolean lowStockOnly = args.has("lowStockOnly") && !args.path("lowStockOnly").isNull()
                ? args.path("lowStockOnly").asBoolean()
                : null;
        Integer expiringDays = args.has("expiringWithinDays") && args.path("expiringWithinDays").isInt()
                ? args.path("expiringWithinDays").asInt()
                : null;

        var items = inventoryService.list(search, null, null, lowStockOnly, expiringDays);
        var summary = inventoryService.getSummary();
        List<Map<String, Object>> compact = items.stream().limit(30).map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.id());
            m.put("name", p.name());
            m.put("quantity", p.quantity());
            m.put("unit", p.unit());
            m.put("minStock", p.minStock());
            m.put("location", p.location().name());
            m.put("lowStock", p.lowStock());
            m.put("expiryDate", p.expiryDate() != null ? p.expiryDate().toString() : null);
            m.put("expiryStatus", p.expiryStatus());
            return m;
        }).toList();

        return new ToolExecutionResult(toJson(Map.of(
                "summary", summary,
                "matchedCount", items.size(),
                "products", compact
        )), null);
    }

    private ToolExecutionResult readShoppingList() {
        var open = shoppingService.listAll().stream()
                .filter(i -> !i.checked())
                .map(i -> Map.of(
                        "id", i.id(),
                        "name", i.name(),
                        "quantity", i.quantity(),
                        "unit", i.unit(),
                        "category", i.category().name(),
                        "source", i.source().name()
                ))
                .toList();
        return new ToolExecutionResult(toJson(Map.of(
                "pendingCount", open.size(),
                "items", open
        )), null);
    }

    private ToolExecutionResult readBillsAndCfe() {
        var bills = billService.listAll();
        var cfe = billService.getCfeMonitor();
        return new ToolExecutionResult(toJson(Map.of(
                "bills", bills,
                "cfeMonitor", cfe
        )), null);
    }

    private ToolExecutionResult readCalendarAgenda(JsonNode args, Long actorUserId) {
        LocalDate today = LocalDate.now(MERIDA);
        LocalDate start = parseDateOr(textOrNull(args, "startDate"), today);
        LocalDate end = parseDateOr(textOrNull(args, "endDate"), start);
        if (end.isBefore(start)) end = start;
        boolean onlyMe = args.path("onlyMe").asBoolean(false);
        var feed = calendarService.getFeed(start, end, null, onlyMe ? actorUserId : null);
        return new ToolExecutionResult(toJson(Map.of(
                "start", start.toString(),
                "end", end.toString(),
                "items", feed
        )), null);
    }

    private ToolExecutionResult readFreeFamilyTime(JsonNode args) {
        LocalDate date = parseDateOr(textOrNull(args, "date"), LocalDate.now(MERIDA));
        int minMinutes = args.path("minMinutes").asInt(60);
        return new ToolExecutionResult(
                toJson(calendarService.findFreeSlots(date, List.of(), minMinutes, LocalTime.of(8, 0), LocalTime.of(22, 0))),
                null
        );
    }

    private ToolExecutionResult readDirectory(JsonNode args) {
        String search = textOrNull(args, "search");
        ServiceType st = null;
        String rawType = textOrNull(args, "serviceType");
        if (rawType != null) {
            try {
                st = ServiceType.valueOf(rawType.toUpperCase(Locale.ROOT));
            } catch (Exception ignored) {
            }
        }
        var contacts = directoryService.listContacts(st, null, search);
        return new ToolExecutionResult(toJson(Map.of(
                "count", contacts.size(),
                "contacts", contacts
        )), null);
    }

    private ToolExecutionResult readMenuAndIngredients() {
        LocalDate today = LocalDate.now(MERIDA);
        var week = mealService.getWeekPlan(today);
        var cookable = mealService.listRecipes(true, null).stream()
                .map(r -> Map.of("id", r.id(), "name", r.name(), "servings", r.servings()))
                .toList();
        var expiring = inventoryService.list(null, null, null, null, 7).stream()
                .map(p -> Map.of(
                        "name", p.name(),
                        "quantity", p.quantity(),
                        "unit", p.unit(),
                        "expiryDate", p.expiryDate() != null ? p.expiryDate().toString() : ""
                ))
                .toList();
        return new ToolExecutionResult(toJson(Map.of(
                "today", today.toString(),
                "weekPlan", week,
                "cookableRecipes", cookable,
                "expiringWithin7Days", expiring
        )), null);
    }

    // ---- Controlled Write Proposal Tool Implementations ----

    private ToolExecutionResult proposeInventoryAdjust(JsonNode args, Long conversationId, Long actorUserId) {
        String nameQuery = textOrNull(args, "productName");
        Long productId = args.has("productId") && args.path("productId").isNumber()
                ? args.path("productId").asLong() : null;
        BigDecimal delta = args.has("delta") && args.path("delta").isNumber()
                ? args.path("delta").decimalValue() : BigDecimal.valueOf(-1);
        String note = textOrNull(args, "note");

        InventoryDtos.ProductResponse matched = null;
        if (productId != null) {
            try {
                matched = inventoryService.getById(productId);
            } catch (Exception ignored) {
            }
        }
        if (matched == null && nameQuery != null) {
            var list = inventoryService.list(nameQuery, null, null, null, null);
            if (!list.isEmpty()) matched = list.get(0);
        }
        if (matched == null) {
            return new ToolExecutionResult(toJson(Map.of(
                    "status", "NOT_FOUND",
                    "message", "No se encontró el producto '" + nameQuery + "' en el inventario."
            )), null);
        }

        ObjectNode payload = objectMapper.createObjectNode();
        payload.put("productId", matched.id());
        payload.put("productName", matched.name());
        payload.put("unit", matched.unit());
        payload.put("currentQuantity", matched.quantity());
        payload.put("delta", delta);
        if (note != null) payload.put("note", note);

        String verb = delta.compareTo(BigDecimal.ZERO) < 0 ? "Descontar" : "Sumar";
        String summary = verb + " " + delta.abs().stripTrailingZeros().toPlainString() + " "
                + matched.unit() + " de " + matched.name()
                + " (stock actual: " + matched.quantity().stripTrailingZeros().toPlainString() + ")";

        AgentPendingAction action = new AgentPendingAction();
        action.setConversationId(conversationId);
        action.setUserId(actorUserId);
        action.setActionType(AgentActionType.INVENTORY_ADJUST);
        action.setStatus(AgentActionStatus.PENDING);
        action.setSummary(summary);
        action.setPayloadJson(payload);
        action = actionRepository.save(action);

        return new ToolExecutionResult(toJson(Map.of(
                "status", "PENDING_CONFIRMATION",
                "actionId", action.getId(),
                "summary", summary
        )), action);
    }

    private ToolExecutionResult proposeAddShoppingItem(JsonNode args, Long conversationId, Long actorUserId) {
        String name = textOrNull(args, "name");
        if (name == null) {
            return new ToolExecutionResult(toJson(Map.of("error", "Falta el nombre del artículo.")), null);
        }
        BigDecimal qty = args.has("quantity") && args.path("quantity").isNumber()
                ? args.path("quantity").decimalValue().abs()
                : BigDecimal.ONE;
        if (qty.compareTo(BigDecimal.ZERO) <= 0) qty = BigDecimal.ONE;
        String unit = Optional.ofNullable(textOrNull(args, "unit")).orElse("pzas");
        String cat = Optional.ofNullable(textOrNull(args, "category")).orElse("DESPENSA").toUpperCase(Locale.ROOT);

        ObjectNode payload = objectMapper.createObjectNode();
        payload.put("name", name);
        payload.put("quantity", qty);
        payload.put("unit", unit);
        payload.put("category", cat);

        String summary = "Agregar " + qty.stripTrailingZeros().toPlainString() + " " + unit
                + " de " + name + " a la Lista de Compras";

        AgentPendingAction action = new AgentPendingAction();
        action.setConversationId(conversationId);
        action.setUserId(actorUserId);
        action.setActionType(AgentActionType.ADD_SHOPPING_ITEM);
        action.setStatus(AgentActionStatus.PENDING);
        action.setSummary(summary);
        action.setPayloadJson(payload);
        action = actionRepository.save(action);

        return new ToolExecutionResult(toJson(Map.of(
                "status", "PENDING_CONFIRMATION",
                "actionId", action.getId(),
                "summary", summary
        )), action);
    }

    private ToolExecutionResult proposeTaskStatusChange(JsonNode args, Long conversationId, Long actorUserId) {
        Long taskId = args.has("taskId") && args.path("taskId").isNumber()
                ? args.path("taskId").asLong() : null;
        String taskTitle = textOrNull(args, "taskTitle");
        String rawStatus = Optional.ofNullable(textOrNull(args, "newStatus")).orElse("DONE").toUpperCase(Locale.ROOT);
        TaskStatus targetStatus;
        try {
            targetStatus = TaskStatus.valueOf(rawStatus);
        } catch (Exception e) {
            targetStatus = TaskStatus.DONE;
        }

        List<TaskDtos.TaskResponse> allActive = taskService.listActiveTasks(null);
        TaskDtos.TaskResponse matched = null;
        if (taskId != null) {
            matched = allActive.stream().filter(t -> t.id().equals(taskId)).findFirst().orElse(null);
        }
        if (matched == null && taskTitle != null) {
            String q = taskTitle.toLowerCase(Locale.ROOT);
            matched = allActive.stream()
                    .filter(t -> t.title().toLowerCase(Locale.ROOT).contains(q))
                    .findFirst()
                    .orElse(null);
        }
        if (matched == null) {
            return new ToolExecutionResult(toJson(Map.of(
                    "status", "NOT_FOUND",
                    "message", "No se encontró ninguna tarea activa que coincida."
            )), null);
        }

        ObjectNode payload = objectMapper.createObjectNode();
        payload.put("taskId", matched.id());
        payload.put("taskTitle", matched.title());
        payload.put("currentStatus", matched.status().name());
        payload.put("newStatus", targetStatus.name());
        payload.put("requirePhoto", matched.requirePhoto());
        payload.put("photoCount", matched.photoCount());

        // CRITICAL INVARIANT: tasks with requirePhoto=true and 0 photos CANNOT be marked DONE by the agent
        boolean blockedByPhoto = targetStatus == TaskStatus.DONE
                && matched.requirePhoto()
                && matched.photoCount() == 0;

        AgentPendingAction action = new AgentPendingAction();
        action.setConversationId(conversationId);
        action.setUserId(actorUserId);
        action.setActionType(AgentActionType.TASK_STATUS_CHANGE);
        action.setPayloadJson(payload);

        if (blockedByPhoto) {
            action.setStatus(AgentActionStatus.BLOCKED_PHOTO);
            action.setBlockedTaskId(matched.id());
            action.setSummary("Requiere foto obligatoria: \"" + matched.title() + "\"");
            action.setResultMessage("Esta tarea exige evidencia fotográfica antes de completarse. Usa el botón de cámara.");
            action = actionRepository.save(action);
            return new ToolExecutionResult(toJson(Map.of(
                    "status", "BLOCKED_PHOTO",
                    "actionId", action.getId(),
                    "taskId", matched.id(),
                    "message", "La tarea '" + matched.title() + "' exige foto obligatoria. No puede marcarse como Hecho desde el chat; el usuario debe tomar la foto."
            )), action);
        }

        String statusEs = switch (targetStatus) {
            case TODO -> "Por hacer";
            case IN_PROGRESS -> "En progreso";
            case DONE -> "Hecho";
        };
        String summary = "Cambiar tarea \"" + matched.title() + "\" a " + statusEs;
        action.setStatus(AgentActionStatus.PENDING);
        action.setSummary(summary);
        action = actionRepository.save(action);

        return new ToolExecutionResult(toJson(Map.of(
                "status", "PENDING_CONFIRMATION",
                "actionId", action.getId(),
                "summary", summary
        )), action);
    }

    private ToolExecutionResult proposeCalendarEvent(JsonNode args, Long conversationId, Long actorUserId) {
        String title = textOrNull(args, "title");
        String dateStr = textOrNull(args, "date");
        if (title == null || dateStr == null) {
            return new ToolExecutionResult(toJson(Map.of("error", "Falta título o fecha YYYY-MM-DD.")), null);
        }
        LocalDate date = parseDateOr(dateStr, LocalDate.now(MERIDA));
        boolean allDay = args.path("allDay").asBoolean(false);
        String startTime = Optional.ofNullable(textOrNull(args, "startTime")).orElse("18:00");
        String endTime = Optional.ofNullable(textOrNull(args, "endTime")).orElse("20:00");
        String location = textOrNull(args, "location");
        boolean allFamily = !args.has("allFamily") || args.path("allFamily").asBoolean(true);
        String notes = textOrNull(args, "notes");

        ObjectNode payload = objectMapper.createObjectNode();
        payload.put("title", title);
        payload.put("date", date.toString());
        payload.put("startTime", startTime);
        payload.put("endTime", endTime);
        payload.put("allDay", allDay);
        payload.put("allFamily", allFamily);
        if (location != null) payload.put("location", location);
        if (notes != null) payload.put("notes", notes);

        String summary = "Agendar \"" + title + "\" el " + date
                + (allDay ? " (todo el día)" : " de " + startTime + " a " + endTime);

        AgentPendingAction action = new AgentPendingAction();
        action.setConversationId(conversationId);
        action.setUserId(actorUserId);
        action.setActionType(AgentActionType.CREATE_CALENDAR_EVENT);
        action.setStatus(AgentActionStatus.PENDING);
        action.setSummary(summary);
        action.setPayloadJson(payload);
        action = actionRepository.save(action);

        return new ToolExecutionResult(toJson(Map.of(
                "status", "PENDING_CONFIRMATION",
                "actionId", action.getId(),
                "summary", summary
        )), action);
    }

    // ---- Confirmed Action Executor ----

    public String executeConfirmedAction(AgentPendingAction action, Long actorUserId) {
        JsonNode p = action.getPayloadJson();
        return switch (action.getActionType()) {
            case INVENTORY_ADJUST -> {
                long productId = p.path("productId").asLong();
                BigDecimal delta = p.path("delta").decimalValue();
                String note = textOrNull(p, "note");
                var res = inventoryService.adjust(
                        productId,
                        new InventoryDtos.AdjustInventoryRequest(
                                delta,
                                InventoryLogSource.AGENT,
                                note != null ? note : "Ajuste confirmado con Agente IA",
                                null
                        ),
                        actorUserId
                );
                yield "Inventario actualizado: " + res.product().name() + " ahora tiene "
                        + res.product().quantity().stripTrailingZeros().toPlainString() + " " + res.product().unit()
                        + (res.addedToShoppingList() ? " (se agregó a Lista de Compras por stock bajo)." : ".");
            }
            case ADD_SHOPPING_ITEM -> {
                String name = p.path("name").asText();
                BigDecimal qty = p.path("quantity").decimalValue();
                String unit = p.path("unit").asText("pzas");
                ProductCategory cat = ProductCategory.DESPENSA;
                try {
                    cat = ProductCategory.valueOf(p.path("category").asText("DESPENSA").toUpperCase(Locale.ROOT));
                } catch (Exception ignored) {
                }
                var created = shoppingService.create(
                        new ShoppingDtos.CreateShoppingItemRequest(
                                null, name, qty, unit, cat, ShoppingItemSource.AGENT
                        ),
                        actorUserId
                );
                yield "Agregado a Lista de Compras: " + created.quantity().stripTrailingZeros().toPlainString()
                        + " " + created.unit() + " de " + created.name() + ".";
            }
            case TASK_STATUS_CHANGE -> {
                long taskId = p.path("taskId").asLong();
                TaskStatus next = TaskStatus.valueOf(p.path("newStatus").asText("DONE"));
                // TaskService.updateStatus also enforces PHOTO_REQUIRED at domain level!
                var updated = taskService.updateStatus(taskId, next, actorUserId);
                yield "Tarea \"" + updated.title() + "\" actualizada a " + updated.status().name() + ".";
            }
            case CREATE_CALENDAR_EVENT -> {
                LocalDate date = LocalDate.parse(p.path("date").asText());
                boolean allDay = p.path("allDay").asBoolean(false);
                LocalTime st = allDay ? LocalTime.MIN : LocalTime.parse(p.path("startTime").asText("18:00"));
                LocalTime et = allDay ? LocalTime.of(23, 59) : LocalTime.parse(p.path("endTime").asText("20:00"));
                if (et.isBefore(st)) et = st.plusHours(1);
                OffsetDateTime startAt = date.atTime(st).atZone(MERIDA).toOffsetDateTime();
                OffsetDateTime endAt = date.atTime(et).atZone(MERIDA).toOffsetDateTime();
                var created = calendarService.createEvent(
                        new CalendarDtos.SaveEventRequest(
                                p.path("title").asText(),
                                EventCategory.FAMILY,
                                startAt,
                                endAt,
                                allDay,
                                textOrNull(p, "location"),
                                p.path("allFamily").asBoolean(true),
                                List.of(),
                                textOrNull(p, "notes")
                        ),
                        actorUserId
                );
                yield "Evento agendado: \"" + created.title() + "\" el " + date + ".";
            }
        };
    }

    // ---- Helpers ----

    private Map<String, Object> tool(
            String name,
            String description,
            Map<String, Object> properties,
            List<String> required
    ) {
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("type", "object");
        params.put("properties", properties);
        if (!required.isEmpty()) {
            params.put("required", required);
        }
        return Map.of(
                "type", "function",
                "function", Map.of(
                        "name", name,
                        "description", description,
                        "parameters", params
                )
        );
    }

    private Map<String, Object> prop(String type, String description) {
        return Map.of("type", type, "description", description);
    }

    private String textOrNull(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.path(field).isNull()) return null;
        String t = node.path(field).asText("").trim();
        return t.isEmpty() ? null : t;
    }

    private LocalDate parseDateOr(String raw, LocalDate fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            return LocalDate.parse(raw.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return "{}";
        }
    }
}
