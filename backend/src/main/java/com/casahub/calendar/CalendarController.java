package com.casahub.calendar;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;

@RestController
@RequestMapping("/api/calendar")
public class CalendarController {

    private final CalendarService calendarService;

    public CalendarController(CalendarService calendarService) {
        this.calendarService = calendarService;
    }

    @GetMapping("/schedules")
    public List<CalendarDtos.ScheduleResponse> listSchedules(@RequestParam(required = false) Long userId) {
        return calendarService.listSchedules(userId);
    }

    @PostMapping("/schedules")
    public ResponseEntity<CalendarDtos.ScheduleResponse> createSchedule(
            @Valid @RequestBody CalendarDtos.SaveScheduleRequest req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(calendarService.createSchedule(req));
    }

    @PutMapping("/schedules/{id}")
    public CalendarDtos.ScheduleResponse updateSchedule(
            @PathVariable Long id,
            @Valid @RequestBody CalendarDtos.SaveScheduleRequest req
    ) {
        return calendarService.updateSchedule(id, req);
    }

    @PatchMapping("/schedules/{id}/toggle-pause")
    public CalendarDtos.ScheduleResponse togglePause(@PathVariable Long id) {
        return calendarService.togglePause(id);
    }

    @DeleteMapping("/schedules/{id}")
    public ResponseEntity<Void> deleteSchedule(@PathVariable Long id) {
        calendarService.deleteSchedule(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/events")
    public List<CalendarDtos.EventResponse> listEvents(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end
    ) {
        return calendarService.listEvents(start, end);
    }

    @PostMapping("/events")
    public ResponseEntity<CalendarDtos.EventResponse> createEvent(
            @Valid @RequestBody CalendarDtos.SaveEventRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Long actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.status(HttpStatus.CREATED).body(calendarService.createEvent(req, actorId));
    }

    @PutMapping("/events/{id}")
    public CalendarDtos.EventResponse updateEvent(
            @PathVariable Long id,
            @Valid @RequestBody CalendarDtos.SaveEventRequest req
    ) {
        return calendarService.updateEvent(id, req);
    }

    @DeleteMapping("/events/{id}")
    public ResponseEntity<Void> deleteEvent(@PathVariable Long id) {
        calendarService.deleteEvent(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/feed")
    public List<CalendarDtos.FeedItem> getFeed(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end,
            @RequestParam(required = false) String layers,
            @RequestParam(required = false) Long userId
    ) {
        return calendarService.getFeed(start, end, layers, userId);
    }

    @GetMapping("/free-slots")
    public CalendarDtos.FreeSlotsResponse findFreeSlots(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) String userIds,
            @RequestParam(required = false) Integer minMinutes,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.TIME) LocalTime windowStart,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.TIME) LocalTime windowEnd
    ) {
        List<Long> parsedIds = (userIds == null || userIds.isBlank())
                ? List.of()
                : Arrays.stream(userIds.split(","))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .map(Long::parseLong)
                        .toList();
        return calendarService.findFreeSlots(date, parsedIds, minMinutes, windowStart, windowEnd);
    }
}
