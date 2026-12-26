package com.casahub.task;

import jakarta.persistence.*;

import java.time.OffsetDateTime;

@Entity
@Table(name = "task_cycles")
public class TaskCycle {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "recurrence_type", nullable = false, length = 16)
    private TaskRecurrence recurrenceType;

    @Column(nullable = false, length = 140)
    private String label;

    @Column(name = "started_at", nullable = false)
    private OffsetDateTime startedAt;

    @Column(name = "cutoff_at", nullable = false)
    private OffsetDateTime cutoffAt;

    @Column(name = "closed_at")
    private OffsetDateTime closedAt;

    @Column(name = "total_tasks", nullable = false)
    private int totalTasks = 0;

    @Column(name = "completed_tasks", nullable = false)
    private int completedTasks = 0;

    public Long getId() { return id; }
    public TaskRecurrence getRecurrenceType() { return recurrenceType; }
    public void setRecurrenceType(TaskRecurrence recurrenceType) { this.recurrenceType = recurrenceType; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public OffsetDateTime getStartedAt() { return startedAt; }
    public void setStartedAt(OffsetDateTime startedAt) { this.startedAt = startedAt; }
    public OffsetDateTime getCutoffAt() { return cutoffAt; }
    public void setCutoffAt(OffsetDateTime cutoffAt) { this.cutoffAt = cutoffAt; }
    public OffsetDateTime getClosedAt() { return closedAt; }
    public void setClosedAt(OffsetDateTime closedAt) { this.closedAt = closedAt; }
    public int getTotalTasks() { return totalTasks; }
    public void setTotalTasks(int totalTasks) { this.totalTasks = totalTasks; }
    public int getCompletedTasks() { return completedTasks; }
    public void setCompletedTasks(int completedTasks) { this.completedTasks = completedTasks; }
}
