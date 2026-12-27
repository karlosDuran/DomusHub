package com.casahub.calendar;

import com.casahub.task.TaskDtos;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

public final class CalendarDtos {
    private CalendarDtos() {}

    public record ScheduleResponse(
            Long id,
            Long userId,
            TaskDtos.UserRef user,
            String title,
            ScheduleCategory category,
            List<Integer> daysOfWeek,
            LocalTime startTime,
            LocalTime endTime,
            String location,
            boolean paused,
            String notes
    ) {}

    public record SaveScheduleRequest(
            @NotNull Long userId,
            @NotBlank @Size(max = 160) String title,
            ScheduleCategory category,
            @NotEmpty List<Integer> daysOfWeek,
            @NotNull LocalTime startTime,
            @NotNull LocalTime endTime,
            @Size(max = 160) String location,
            Boolean paused,
            String notes
    ) {}

    public record EventResponse(
            Long id,
            String title,
            EventCategory category,
            OffsetDateTime startAt,
            OffsetDateTime endAt,
            boolean allDay,
            String location,
            boolean allFamily,
            List<Long> participantIds,
            List<TaskDtos.UserRef> participants,
            TaskDtos.UserRef createdBy,
            String notes
    ) {}

    public record SaveEventRequest(
            @NotBlank @Size(max = 180) String title,
            EventCategory category,
            @NotNull OffsetDateTime startAt,
            @NotNull OffsetDateTime endAt,
            Boolean allDay,
            @Size(max = 180) String location,
            Boolean allFamily,
            List<Long> participantIds,
            String notes
    ) {}

    public record FeedItem(
            String id,
            String layer,
            Long sourceId,
            String title,
            String category,
            LocalDate date,
            String startTime,
            String endTime,
            boolean allDay,
            String location,
            boolean allFamily,
            List<TaskDtos.UserRef> participants,
            String notes,
            Map<String, Object> meta
    ) {}

    public record FreeSlot(
            String startTime,
            String endTime,
            long durationMinutes
    ) {}

    public record FreeSlotsResponse(
            LocalDate date,
            List<TaskDtos.UserRef> participants,
            String windowStart,
            String windowEnd,
            int minMinutes,
            int busyBlocksCount,
            List<FreeSlot> slots
    ) {}
}
