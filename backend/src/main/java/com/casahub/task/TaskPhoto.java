package com.casahub.task;

import jakarta.persistence.*;

import java.time.OffsetDateTime;

@Entity
@Table(name = "task_photos")
public class TaskPhoto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "task_id", nullable = false)
    private Long taskId;

    @Column(name = "file_path", nullable = false, length = 300)
    private String filePath;

    @Column(name = "uploaded_by")
    private Long uploadedBy;

    @Column(length = 240)
    private String caption;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public TaskPhoto() {}

    public TaskPhoto(Long taskId, String filePath, Long uploadedBy, String caption) {
        this.taskId = taskId;
        this.filePath = filePath;
        this.uploadedBy = uploadedBy;
        this.caption = caption;
        this.createdAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public Long getTaskId() { return taskId; }
    public String getFilePath() { return filePath; }
    public Long getUploadedBy() { return uploadedBy; }
    public String getCaption() { return caption; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
