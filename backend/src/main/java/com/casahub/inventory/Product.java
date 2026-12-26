package com.casahub.inventory;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@Entity
@Table(name = "products")
public class Product {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 180)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private ProductCategory category = ProductCategory.DESPENSA;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private ProductLocation location = ProductLocation.ALACENA;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal quantity = BigDecimal.ZERO;

    @Column(nullable = false, length = 16)
    private String unit = "pzas";

    @Column(name = "min_stock", nullable = false, precision = 10, scale = 2)
    private BigDecimal minStock = BigDecimal.ONE;

    @Column(unique = true, length = 80)
    private String barcode;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    @Column(name = "default_pack_multiplier", nullable = false, precision = 10, scale = 2)
    private BigDecimal defaultPackMultiplier = BigDecimal.ONE;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public ProductCategory getCategory() { return category; }
    public void setCategory(ProductCategory category) { this.category = category; }
    public ProductLocation getLocation() { return location; }
    public void setLocation(ProductLocation location) { this.location = location; }
    public BigDecimal getQuantity() { return quantity; }
    public void setQuantity(BigDecimal quantity) { this.quantity = quantity; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public BigDecimal getMinStock() { return minStock; }
    public void setMinStock(BigDecimal minStock) { this.minStock = minStock; }
    public String getBarcode() { return barcode; }
    public void setBarcode(String barcode) { this.barcode = barcode; }
    public LocalDate getExpiryDate() { return expiryDate; }
    public void setExpiryDate(LocalDate expiryDate) { this.expiryDate = expiryDate; }
    public BigDecimal getDefaultPackMultiplier() { return defaultPackMultiplier; }
    public void setDefaultPackMultiplier(BigDecimal defaultPackMultiplier) { this.defaultPackMultiplier = defaultPackMultiplier; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
