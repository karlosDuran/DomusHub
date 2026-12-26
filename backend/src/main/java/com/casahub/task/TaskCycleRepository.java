package com.casahub.task;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface TaskCycleRepository extends JpaRepository<TaskCycle, Long> {
    Optional<TaskCycle> findFirstByRecurrenceTypeAndClosedAtIsNullOrderByStartedAtDesc(TaskRecurrence recurrenceType);
    List<TaskCycle> findAllByOrderByStartedAtDesc();
    List<TaskCycle> findByClosedAtIsNullAndCutoffAtLessThanEqualOrderByCutoffAtAsc(OffsetDateTime now);
    List<TaskCycle> findByRecurrenceTypeOrderByStartedAtDesc(TaskRecurrence recurrenceType);
}
