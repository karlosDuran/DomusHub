package com.casahub.task;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface TaskRepository extends JpaRepository<Task, Long> {
    List<Task> findByArchivedFalseOrderByCreatedAtDesc();
    List<Task> findByArchivedFalseAndAssignedToOrderByCreatedAtDesc(Long assignedTo);
    List<Task> findByCycleIdOrderByStatusAscCreatedAtDesc(Long cycleId);
    List<Task> findByArchivedFalseAndCycleId(Long cycleId);
    List<Task> findByArchivedFalseAndCycleIdIsNull();

    @Query("SELECT t FROM Task t WHERE t.archived = false AND (t.cycleId = :cycleId OR (t.cycleId IS NULL AND :includeOrphans = true))")
    List<Task> findActiveForCutoff(@Param("cycleId") Long cycleId, @Param("includeOrphans") boolean includeOrphans);

    long countByArchivedFalseAndStatusNot(TaskStatus status);
}
