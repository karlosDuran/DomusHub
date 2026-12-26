package com.casahub.inventory;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "inventory_logs")
public class InventoryLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "product_id", nullable = false)
    private Long productId;

    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal delta;

    @Column(name = "quantity_after", nullable = false, precision = 10, scale = 2)
    private BigDecimal quantityAfter;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InventoryLogSource source;

    @Column(name = "reference_id")
    private Long referenceId;

    @Column(length = 280)
    private String note;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public InventoryLog() {}

    public InventoryLog(
            Long productId,
            Long userId,
            BigDecimal delta,
            BigDecimal quantityAfter,
            InventoryLogSource source,
            Long referenceId,
            String note
    ) {
        this.productId = productId;
        this.userId = userId;
        this.delta = delta;
        this.quantityAfter = quantityAfter;
        this.source = source;
        this.referenceId = referenceId;
        this.note = note;
        this.createdAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public Long getProductId() { return productId; }
    public Long getUserId() { return userId; }
    public BigDecimal getDelta() { return delta; }
    public BigDecimal getQuantityAfter() { return quantityAfter; }
    public InventoryLogSource getSource() { return source; }
    public Long getReferenceId() { return referenceId; }
    public String getNote() { return note; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
