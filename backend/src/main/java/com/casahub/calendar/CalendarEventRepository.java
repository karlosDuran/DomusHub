package com.casahub.calendar;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.OffsetDateTime;
import java.util.List;

public interface CalendarEventRepository extends JpaRepository<CalendarEvent, Long> {
    List<CalendarEvent> findAllByOrderByStartAtAsc();
    List<CalendarEvent> findByEndAtGreaterThanEqualAndStartAtLessThanEqualOrderByStartAtAsc(
            OffsetDateTime start, OffsetDateTime end);
}
