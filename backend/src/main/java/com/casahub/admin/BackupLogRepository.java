package com.casahub.admin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BackupLogRepository extends JpaRepository<BackupLog, Long> {
    List<BackupLog> findTop15ByOrderByRanAtDesc();
}
