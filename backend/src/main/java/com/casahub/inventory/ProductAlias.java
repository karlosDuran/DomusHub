package com.casahub.inventory;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "product_aliases")
public class ProductAlias {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "normalized_ticket_text", nullable = false, length = 200)
    private String normalizedTicketText;

    @Column(name = "raw_sample", length = 240)
    private String rawSample;

    @Column(name = "product_id", nullable = false)
    private Long productId;

    @Column(name = "store_name", length = 120)
    private String storeName;

    @Column(name = "pack_multiplier", nullable = false, precision = 10, scale = 2)
    private BigDecimal packMultiplier = BigDecimal.ONE;

    @Column(name = "times_used", nullable = false)
    private int timesUsed = 1;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public Long getId() { return id; }
    public String getNormalizedTicketText() { return normalizedTicketText; }
    public void setNormalizedTicketText(String normalizedTicketText) { this.normalizedTicketText = normalizedTicketText; }
    public String getRawSample() { return rawSample; }
    public void setRawSample(String rawSample) { this.rawSample = rawSample; }
    public Long getProductId() { return productId; }
    public void setProductId(Long productId) { this.productId = productId; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public BigDecimal getPackMultiplier() { return packMultiplier; }
    public void setPackMultiplier(BigDecimal packMultiplier) { this.packMultiplier = packMultiplier; }
    public int getTimesUsed() { return timesUsed; }
    public void setTimesUsed(int timesUsed) { this.timesUsed = timesUsed; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
