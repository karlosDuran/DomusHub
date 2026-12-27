package com.casahub.calendar;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CalendarScheduleRepository extends JpaRepository<CalendarSchedule, Long> {
    List<CalendarSchedule> findAllByOrderByUserIdAscStartTimeAsc();
    List<CalendarSchedule> findByUserIdOrderByStartTimeAsc(Long userId);
    List<CalendarSchedule> findByPausedFalseOrderByStartTimeAsc();
}
