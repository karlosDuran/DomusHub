package com.casahub.admin;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "backup_logs")
public class BackupLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ran_at", nullable = false)
    private OffsetDateTime ranAt = OffsetDateTime.now();

    @Column(nullable = false, length = 20)
    private String status;

    @Column(name = "size_mb", precision = 10, scale = 2)
    private BigDecimal sizeMb;

    @Column(name = "files_synced", nullable = false)
    private int filesSynced = 0;

    @Column(columnDefinition = "TEXT")
    private String message;

    public Long getId() { return id; }
    public OffsetDateTime getRanAt() { return ranAt; }
    public void setRanAt(OffsetDateTime ranAt) { this.ranAt = ranAt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public BigDecimal getSizeMb() { return sizeMb; }
    public void setSizeMb(BigDecimal sizeMb) { this.sizeMb = sizeMb; }
    public int getFilesSynced() { return filesSynced; }
    public void setFilesSynced(int filesSynced) { this.filesSynced = filesSynced; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
}
