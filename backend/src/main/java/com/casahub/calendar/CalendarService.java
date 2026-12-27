package com.casahub.calendar;

import com.casahub.bill.Bill;
import com.casahub.bill.BillRepository;
import com.casahub.common.BusinessRuleException;
import com.casahub.directory.HomeAssetMaintenance;
import com.casahub.directory.HomeAssetMaintenanceRepository;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.task.TaskCycle;
import com.casahub.task.TaskCycleRepository;
import com.casahub.task.TaskDtos;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class CalendarService {

    private static final ZoneId MERIDA = ZoneId.of("America/Merida");
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");
    private static final Set<String> ALL_LAYERS = Set.of(
            "schedules", "events", "bills", "task_cutoffs", "maintenance"
    );

    private final CalendarScheduleRepository scheduleRepository;
    private final CalendarEventRepository eventRepository;
    private final UserRepository userRepository;
    private final BillRepository billRepository;
    private final TaskCycleRepository taskCycleRepository;
    private final HomeAssetMaintenanceRepository maintenanceRepository;

    public CalendarService(
            CalendarScheduleRepository scheduleRepository,
            CalendarEventRepository eventRepository,
            UserRepository userRepository,
            BillRepository billRepository,
            TaskCycleRepository taskCycleRepository,
            HomeAssetMaintenanceRepository maintenanceRepository
    ) {
        this.scheduleRepository = scheduleRepository;
        this.eventRepository = eventRepository;
        this.userRepository = userRepository;
        this.billRepository = billRepository;
        this.taskCycleRepository = taskCycleRepository;
        this.maintenanceRepository = maintenanceRepository;
    }

    // ---- Schedules ----

    public List<CalendarDtos.ScheduleResponse> listSchedules(Long userId) {
        Map<Long, User> users = loadUsersMap();
        List<CalendarSchedule> list = userId != null
                ? scheduleRepository.findByUserIdOrderByStartTimeAsc(userId)
                : scheduleRepository.findAllByOrderByUserIdAscStartTimeAsc();
        return list.stream().map(s -> toScheduleResponse(s, users)).toList();
    }

    @Transactional
    public CalendarDtos.ScheduleResponse createSchedule(CalendarDtos.SaveScheduleRequest req) {
        CalendarSchedule s = new CalendarSchedule();
        applySchedule(s, req);
        s = scheduleRepository.save(s);
        return toScheduleResponse(s, loadUsersMap());
    }

    @Transactional
    public CalendarDtos.ScheduleResponse updateSchedule(Long id, CalendarDtos.SaveScheduleRequest req) {
        CalendarSchedule s = scheduleRepository.findById(id)
                .orElseThrow(() -> new BusinessRuleException("SCHEDULE_NOT_FOUND", "Horario no encontrado.", HttpStatus.NOT_FOUND));
        applySchedule(s, req);
        s.setUpdatedAt(OffsetDateTime.now());
        s = scheduleRepository.save(s);
        return toScheduleResponse(s, loadUsersMap());
    }

    @Transactional
    public CalendarDtos.ScheduleResponse togglePause(Long id) {
        CalendarSchedule s = scheduleRepository.findById(id)
                .orElseThrow(() -> new BusinessRuleException("SCHEDULE_NOT_FOUND", "Horario no encontrado.", HttpStatus.NOT_FOUND));
        s.setPaused(!s.isPaused());
        s.setUpdatedAt(OffsetDateTime.now());
        s = scheduleRepository.save(s);
        return toScheduleResponse(s, loadUsersMap());
    }

    @Transactional
    public void deleteSchedule(Long id) {
        if (!scheduleRepository.existsById(id)) {
            throw new BusinessRuleException("SCHEDULE_NOT_FOUND", "Horario no encontrado.", HttpStatus.NOT_FOUND);
        }
        scheduleRepository.deleteById(id);
    }

    // ---- Events ----

    public List<CalendarDtos.EventResponse> listEvents(LocalDate start, LocalDate end) {
        Map<Long, User> users = loadUsersMap();
        List<CalendarEvent> list;
        if (start != null && end != null) {
            OffsetDateTime from = start.atStartOfDay(MERIDA).toOffsetDateTime();
            OffsetDateTime to = end.plusDays(1).atStartOfDay(MERIDA).minusNanos(1).toOffsetDateTime();
            list = eventRepository.findByEndAtGreaterThanEqualAndStartAtLessThanEqualOrderByStartAtAsc(from, to);
        } else {
            list = eventRepository.findAllByOrderByStartAtAsc();
        }
        return list.stream().map(e -> toEventResponse(e, users)).toList();
    }

    @Transactional
    public CalendarDtos.EventResponse createEvent(CalendarDtos.SaveEventRequest req, Long actorUserId) {
        CalendarEvent e = new CalendarEvent();
        applyEvent(e, req);
        e.setCreatedBy(actorUserId);
        e = eventRepository.save(e);
        return toEventResponse(e, loadUsersMap());
    }

    @Transactional
    public CalendarDtos.EventResponse updateEvent(Long id, CalendarDtos.SaveEventRequest req) {
        CalendarEvent e = eventRepository.findById(id)
                .orElseThrow(() -> new BusinessRuleException("EVENT_NOT_FOUND", "Evento no encontrado.", HttpStatus.NOT_FOUND));
        applyEvent(e, req);
        e.setUpdatedAt(OffsetDateTime.now());
        e = eventRepository.save(e);
        return toEventResponse(e, loadUsersMap());
    }

    @Transactional
    public void deleteEvent(Long id) {
        if (!eventRepository.existsById(id)) {
            throw new BusinessRuleException("EVENT_NOT_FOUND", "Evento no encontrado.", HttpStatus.NOT_FOUND);
        }
        eventRepository.deleteById(id);
    }

    // ---- Unified Multi-Layer Feed ----

    public List<CalendarDtos.FeedItem> getFeed(
            LocalDate startParam,
            LocalDate endParam,
            String layersParam,
            Long userId
    ) {
        LocalDate start = startParam != null ? startParam : LocalDate.now(MERIDA);
        LocalDate end = endParam != null ? endParam : start.plusDays(6);
        if (end.isBefore(start)) {
            throw new BusinessRuleException("INVALID_DATE_RANGE", "La fecha fin debe ser igual o posterior al inicio.", HttpStatus.BAD_REQUEST);
        }
        if (ChronoUnit.DAYS.between(start, end) > 93) {
            throw new BusinessRuleException("DATE_RANGE_TOO_LARGE", "El rango máximo del calendario es de 93 días.", HttpStatus.BAD_REQUEST);
        }

        Set<String> layers = parseLayers(layersParam);
        Map<Long, User> users = loadUsersMap();
        List<CalendarDtos.FeedItem> items = new ArrayList<>();

        // Layer 1: Recurring Fixed Schedules (respecting isPaused)
        if (layers.contains("schedules")) {
            List<CalendarSchedule> activeSchedules = scheduleRepository.findByPausedFalseOrderByStartTimeAsc();
            for (CalendarSchedule s : activeSchedules) {
                if (userId != null && !userId.equals(s.getUserId())) {
                    continue;
                }
                Set<Integer> dowSet = new HashSet<>(parseIntCsv(s.getDaysOfWeek()));
                TaskDtos.UserRef owner = toUserRef(users.get(s.getUserId()));
                List<TaskDtos.UserRef> participants = owner != null ? List.of(owner) : List.of();
                for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) {
                    if (dowSet.contains(d.getDayOfWeek().getValue())) {
                        items.add(new CalendarDtos.FeedItem(
                                "schedule-" + s.getId() + "-" + d,
                                "schedules",
                                s.getId(),
                                s.getTitle(),
                                s.getCategory().name(),
                                d,
                                s.getStartTime().format(HH_MM),
                                s.getEndTime().format(HH_MM),
                                false,
                                s.getLocation(),
                                false,
                                participants,
                                s.getNotes(),
                                Map.of("userId", s.getUserId())
                        ));
                    }
                }
            }
        }

        // Layer 2: One-off Events / Outings
        if (layers.contains("events")) {
            OffsetDateTime rangeStart = start.atStartOfDay(MERIDA).toOffsetDateTime();
            OffsetDateTime rangeEnd = end.plusDays(1).atStartOfDay(MERIDA).minusNanos(1).toOffsetDateTime();
            List<CalendarEvent> events = eventRepository
                    .findByEndAtGreaterThanEqualAndStartAtLessThanEqualOrderByStartAtAsc(rangeStart, rangeEnd);
            for (CalendarEvent e : events) {
                List<Long> pIds = parseLongCsv(e.getParticipantIds());
                if (userId != null && !e.isAllFamily() && !pIds.contains(userId)) {
                    continue;
                }
                ZonedDateTime zStart = e.getStartAt().atZoneSameInstant(MERIDA);
                ZonedDateTime zEnd = e.getEndAt().atZoneSameInstant(MERIDA);
                LocalDate evStartDate = zStart.toLocalDate();
                LocalDate evEndDate = zEnd.toLocalDate();
                LocalDate clampedStart = evStartDate.isBefore(start) ? start : evStartDate;
                LocalDate clampedEnd = evEndDate.isAfter(end) ? end : evEndDate;
                List<TaskDtos.UserRef> participants = pIds.stream()
                        .map(users::get)
                        .filter(Objects::nonNull)
                        .map(this::toUserRef)
                        .toList();

                for (LocalDate d = clampedStart; !d.isAfter(clampedEnd); d = d.plusDays(1)) {
                    String st = e.isAllDay() ? null : (d.equals(evStartDate) ? zStart.toLocalTime().format(HH_MM) : "00:00");
                    String et = e.isAllDay() ? null : (d.equals(evEndDate) ? zEnd.toLocalTime().format(HH_MM) : "23:59");
                    items.add(new CalendarDtos.FeedItem(
                            "event-" + e.getId() + "-" + d,
                            "events",
                            e.getId(),
                            e.getTitle(),
                            e.getCategory().name(),
                            d,
                            st,
                            et,
                            e.isAllDay(),
                            e.getLocation(),
                            e.isAllFamily(),
                            participants,
                            e.getNotes(),
                            Map.of(
                                    "startAt", e.getStartAt().toString(),
                                    "endAt", e.getEndAt().toString()
                            )
                    ));
                }
            }
        }

        // Layer 3: Bills Due Dates
        if (layers.contains("bills")) {
            List<Bill> bills = billRepository.findAllByOrderByActiveDescNextDueDateAsc();
            for (Bill b : bills) {
                if (!b.isActive() || b.getNextDueDate() == null) continue;
                LocalDate due = b.getNextDueDate();
                if (!due.isBefore(start) && !due.isAfter(end)) {
                    items.add(new CalendarDtos.FeedItem(
                            "bill-" + b.getId() + "-" + due,
                            "bills",
                            b.getId(),
                            "Vence: " + b.getName(),
                            b.getCategory(),
                            due,
                            null,
                            null,
                            true,
                            null,
                            true,
                            List.of(),
                            b.getNotes(),
                            Map.of(
                                    "estimatedAmount", b.getEstimatedAmount(),
                                    "frequency", b.getFrequency().name(),
                                    "tracksKwh", b.isTracksKwh()
                            )
                    ));
                }
            }
        }

        // Layer 4: Kanban Task Cutoffs
        if (layers.contains("task_cutoffs")) {
            List<TaskCycle> cycles = taskCycleRepository.findAllByOrderByStartedAtDesc();
            for (TaskCycle c : cycles) {
                if (c.getCutoffAt() == null) continue;
                ZonedDateTime cutoffMerida = c.getCutoffAt().atZoneSameInstant(MERIDA);
                LocalDate cutoffDate = cutoffMerida.toLocalDate();
                if (!cutoffDate.isBefore(start) && !cutoffDate.isAfter(end)) {
                    items.add(new CalendarDtos.FeedItem(
                            "cutoff-" + c.getId(),
                            "task_cutoffs",
                            c.getId(),
                            "Corte tareas: " + c.getLabel(),
                            c.getRecurrenceType().name(),
                            cutoffDate,
                            cutoffMerida.toLocalTime().format(HH_MM),
                            null,
                            false,
                            null,
                            true,
                            List.of(),
                            null,
                            Map.of(
                                    "recurrenceType", c.getRecurrenceType().name(),
                                    "closed", c.getClosedAt() != null
                            )
                    ));
                }
            }
        }

        // Layer 5: Home Assets Preventive Maintenance
        if (layers.contains("maintenance")) {
            List<HomeAssetMaintenance> assets = maintenanceRepository.findAllByOrderByNextServiceDateAsc();
            for (HomeAssetMaintenance m : assets) {
                LocalDate nextDate = m.getNextServiceDate();
                if (nextDate != null && !nextDate.isBefore(start) && !nextDate.isAfter(end)) {
                    items.add(new CalendarDtos.FeedItem(
                            "maintenance-" + m.getId() + "-" + nextDate,
                            "maintenance",
                            m.getId(),
                            "Mantenimiento: " + m.getName(),
                            m.getCategory().name(),
                            nextDate,
                            null,
                            null,
                            true,
                            null,
                            true,
                            List.of(),
                            m.getNotes(),
                            Map.of("intervalMonths", m.getIntervalMonths())
                    ));
                }
            }
        }

        items.sort(Comparator
                .comparing(CalendarDtos.FeedItem::date)
                .thenComparing((CalendarDtos.FeedItem i) -> !i.allDay())
                .thenComparing(i -> i.startTime() != null ? i.startTime() : "00:00")
                .thenComparing(CalendarDtos.FeedItem::title, String.CASE_INSENSITIVE_ORDER));

        return items;
    }

    // ---- Common Free Slots Finder ----

    public CalendarDtos.FreeSlotsResponse findFreeSlots(
            LocalDate dateParam,
            List<Long> requestedUserIds,
            Integer minMinutesParam,
            LocalTime windowStartParam,
            LocalTime windowEndParam
    ) {
        LocalDate date = dateParam != null ? dateParam : LocalDate.now(MERIDA);
        int minMinutes = (minMinutesParam != null && minMinutesParam >= 15) ? minMinutesParam : 60;
        LocalTime windowStart = windowStartParam != null ? windowStartParam : LocalTime.of(8, 0);
        LocalTime windowEnd = windowEndParam != null ? windowEndParam : LocalTime.of(22, 0);
        if (!windowEnd.isAfter(windowStart)) {
            throw new BusinessRuleException("INVALID_WINDOW", "La hora de cierre debe ser posterior a la de inicio.", HttpStatus.BAD_REQUEST);
        }

        List<User> allActiveUsers = userRepository.findAllByOrderByIdAsc().stream()
                .filter(User::isActive)
                .toList();
        Set<Long> targetIds;
        if (requestedUserIds != null && !requestedUserIds.isEmpty()) {
            targetIds = new LinkedHashSet<>(requestedUserIds);
        } else {
            targetIds = allActiveUsers.stream().map(User::getId).collect(Collectors.toCollection(LinkedHashSet::new));
        }

        List<TaskDtos.UserRef> participantRefs = allActiveUsers.stream()
                .filter(u -> targetIds.contains(u.getId()))
                .map(this::toUserRef)
                .toList();

        List<LocalTime[]> busy = new ArrayList<>();
        int dow = date.getDayOfWeek().getValue();

        // Busy intervals from non-paused fixed schedules
        for (CalendarSchedule s : scheduleRepository.findByPausedFalseOrderByStartTimeAsc()) {
            if (!targetIds.contains(s.getUserId())) continue;
            if (!parseIntCsv(s.getDaysOfWeek()).contains(dow)) continue;
            LocalTime clampedStart = s.getStartTime().isBefore(windowStart) ? windowStart : s.getStartTime();
            LocalTime clampedEnd = s.getEndTime().isAfter(windowEnd) ? windowEnd : s.getEndTime();
            if (clampedEnd.isAfter(clampedStart)) {
                busy.add(new LocalTime[]{clampedStart, clampedEnd});
            }
        }

        // Busy intervals from calendar events on that date
        ZonedDateTime dayWinStart = date.atTime(windowStart).atZone(MERIDA);
        ZonedDateTime dayWinEnd = date.atTime(windowEnd).atZone(MERIDA);
        List<CalendarEvent> events = eventRepository
                .findByEndAtGreaterThanEqualAndStartAtLessThanEqualOrderByStartAtAsc(
                        dayWinStart.toOffsetDateTime(), dayWinEnd.toOffsetDateTime());
        for (CalendarEvent e : events) {
            List<Long> pIds = parseLongCsv(e.getParticipantIds());
            boolean affectsTarget = e.isAllFamily() || pIds.stream().anyMatch(targetIds::contains);
            if (!affectsTarget) continue;

            if (e.isAllDay()) {
                busy.add(new LocalTime[]{windowStart, windowEnd});
                continue;
            }
            ZonedDateTime zStart = e.getStartAt().atZoneSameInstant(MERIDA);
            ZonedDateTime zEnd = e.getEndAt().atZoneSameInstant(MERIDA);
            ZonedDateTime cs = zStart.isBefore(dayWinStart) ? dayWinStart : zStart;
            ZonedDateTime ce = zEnd.isAfter(dayWinEnd) ? dayWinEnd : zEnd;
            if (ce.isAfter(cs)) {
                busy.add(new LocalTime[]{cs.toLocalTime(), ce.toLocalTime()});
            }
        }

        // Merge overlapping busy intervals
        busy.sort(Comparator.comparing(a -> a[0]));
        List<LocalTime[]> merged = new ArrayList<>();
        for (LocalTime[] interval : busy) {
            if (merged.isEmpty() || interval[0].isAfter(merged.get(merged.size() - 1)[1])) {
                merged.add(new LocalTime[]{interval[0], interval[1]});
            } else if (interval[1].isAfter(merged.get(merged.size() - 1)[1])) {
                merged.get(merged.size() - 1)[1] = interval[1];
            }
        }

        // Compute free gaps
        List<CalendarDtos.FreeSlot> freeSlots = new ArrayList<>();
        LocalTime cursor = windowStart;
        for (LocalTime[] b : merged) {
            if (b[0].isAfter(cursor)) {
                long mins = Duration.between(cursor, b[0]).toMinutes();
                if (mins >= minMinutes) {
                    freeSlots.add(new CalendarDtos.FreeSlot(cursor.format(HH_MM), b[0].format(HH_MM), mins));
                }
            }
            if (b[1].isAfter(cursor)) {
                cursor = b[1];
            }
        }
        if (windowEnd.isAfter(cursor)) {
            long mins = Duration.between(cursor, windowEnd).toMinutes();
            if (mins >= minMinutes) {
                freeSlots.add(new CalendarDtos.FreeSlot(cursor.format(HH_MM), windowEnd.format(HH_MM), mins));
            }
        }

        return new CalendarDtos.FreeSlotsResponse(
                date,
                participantRefs,
                windowStart.format(HH_MM),
                windowEnd.format(HH_MM),
                minMinutes,
                merged.size(),
                freeSlots
        );
    }

    // ---- Internal Helpers ----

    private void applySchedule(CalendarSchedule s, CalendarDtos.SaveScheduleRequest req) {
        if (!userRepository.existsById(req.userId())) {
            throw new BusinessRuleException("USER_NOT_FOUND", "Integrante no encontrado.", HttpStatus.BAD_REQUEST);
        }
        if (!req.endTime().isAfter(req.startTime())) {
            throw new BusinessRuleException("INVALID_TIME_RANGE", "La hora de fin debe ser mayor a la hora de inicio.", HttpStatus.BAD_REQUEST);
        }
        List<Integer> cleanDays = req.daysOfWeek().stream()
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();
        if (cleanDays.isEmpty() || cleanDays.stream().anyMatch(d -> d < 1 || d > 7)) {
            throw new BusinessRuleException("INVALID_DAYS", "Los días deben estar entre 1 (Lun) y 7 (Dom).", HttpStatus.BAD_REQUEST);
        }
        s.setUserId(req.userId());
        s.setTitle(req.title().trim());
        s.setCategory(req.category() != null ? req.category() : ScheduleCategory.OTHER);
        s.setDaysOfWeek(cleanDays.stream().map(String::valueOf).collect(Collectors.joining(",")));
        s.setStartTime(req.startTime());
        s.setEndTime(req.endTime());
        s.setLocation(trimToNull(req.location()));
        s.setPaused(Boolean.TRUE.equals(req.paused()));
        s.setNotes(trimToNull(req.notes()));
    }

    private void applyEvent(CalendarEvent e, CalendarDtos.SaveEventRequest req) {
        if (req.endAt().isBefore(req.startAt())) {
            throw new BusinessRuleException("INVALID_EVENT_RANGE", "La fecha/hora de fin no puede ser anterior al inicio.", HttpStatus.BAD_REQUEST);
        }
        boolean allFamily = req.allFamily() == null || req.allFamily();
        e.setTitle(req.title().trim());
        e.setCategory(req.category() != null ? req.category() : EventCategory.FAMILY);
        e.setStartAt(req.startAt());
        e.setEndAt(req.endAt());
        e.setAllDay(Boolean.TRUE.equals(req.allDay()));
        e.setLocation(trimToNull(req.location()));
        e.setAllFamily(allFamily);
        if (allFamily || req.participantIds() == null || req.participantIds().isEmpty()) {
            e.setParticipantIds(null);
        } else {
            String csv = req.participantIds().stream()
                    .filter(Objects::nonNull)
                    .distinct()
                    .sorted()
                    .map(String::valueOf)
                    .collect(Collectors.joining(","));
            e.setParticipantIds(csv.isEmpty() ? null : csv);
        }
        e.setNotes(trimToNull(req.notes()));
    }

    private CalendarDtos.ScheduleResponse toScheduleResponse(CalendarSchedule s, Map<Long, User> users) {
        return new CalendarDtos.ScheduleResponse(
                s.getId(),
                s.getUserId(),
                toUserRef(users.get(s.getUserId())),
                s.getTitle(),
                s.getCategory(),
                parseIntCsv(s.getDaysOfWeek()),
                s.getStartTime(),
                s.getEndTime(),
                s.getLocation(),
                s.isPaused(),
                s.getNotes()
        );
    }

    private CalendarDtos.EventResponse toEventResponse(CalendarEvent e, Map<Long, User> users) {
        List<Long> pIds = parseLongCsv(e.getParticipantIds());
        List<TaskDtos.UserRef> participants = pIds.stream()
                .map(users::get)
                .filter(Objects::nonNull)
                .map(this::toUserRef)
                .toList();
        return new CalendarDtos.EventResponse(
                e.getId(),
                e.getTitle(),
                e.getCategory(),
                e.getStartAt(),
                e.getEndAt(),
                e.isAllDay(),
                e.getLocation(),
                e.isAllFamily(),
                pIds,
                participants,
                toUserRef(e.getCreatedBy() != null ? users.get(e.getCreatedBy()) : null),
                e.getNotes()
        );
    }

    private Map<Long, User> loadUsersMap() {
        return userRepository.findAllByOrderByIdAsc().stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
    }

    private TaskDtos.UserRef toUserRef(User u) {
        if (u == null) return null;
        return new TaskDtos.UserRef(u.getId(), u.getName(), u.getAvatarColor(), u.getAvatarInitials());
    }

    private Set<String> parseLayers(String layersParam) {
        if (layersParam == null || layersParam.isBlank()) {
            return ALL_LAYERS;
        }
        Set<String> result = Arrays.stream(layersParam.split(","))
                .map(String::trim)
                .map(String::toLowerCase)
                .filter(ALL_LAYERS::contains)
                .collect(Collectors.toSet());
        return result.isEmpty() ? ALL_LAYERS : result;
    }

    private List<Integer> parseIntCsv(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        List<Integer> list = new ArrayList<>();
        for (String part : csv.split(",")) {
            try {
                list.add(Integer.parseInt(part.trim()));
            } catch (NumberFormatException ignored) {
            }
        }
        return list;
    }

    private List<Long> parseLongCsv(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        List<Long> list = new ArrayList<>();
        for (String part : csv.split(",")) {
            try {
                list.add(Long.parseLong(part.trim()));
            } catch (NumberFormatException ignored) {
            }
        }
        return list;
    }

    private String trimToNull(String val) {
        if (val == null) return null;
        String t = val.trim();
        return t.isEmpty() ? null : t;
    }
}
