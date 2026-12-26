package com.casahub.task;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TaskTemplateRepository extends JpaRepository<TaskTemplate, Long> {
    List<TaskTemplate> findAllByOrderByActiveDescTitleAsc();
    List<TaskTemplate> findByActiveTrueAndRecurrenceOrderByIdAsc(TaskRecurrence recurrence);
}
