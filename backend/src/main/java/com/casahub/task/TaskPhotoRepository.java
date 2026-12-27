package com.casahub.task;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;

public interface TaskPhotoRepository extends JpaRepository<TaskPhoto, Long> {
    long countByTaskId(Long taskId);
    List<TaskPhoto> findByTaskIdOrderByCreatedAtDesc(Long taskId);
    List<TaskPhoto> findByTaskIdInOrderByCreatedAtDesc(Collection<Long> taskIds);
    List<TaskPhoto> findByCreatedAtBefore(OffsetDateTime cutoff);

    @Query("SELECT p.taskId, COUNT(p) FROM TaskPhoto p WHERE p.taskId IN :taskIds GROUP BY p.taskId")
    List<Object[]> countGroupedByTaskId(@Param("taskIds") Collection<Long> taskIds);
}
