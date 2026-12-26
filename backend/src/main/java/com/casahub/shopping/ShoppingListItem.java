package com.casahub.shopping;

import com.casahub.inventory.ProductCategory;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "shopping_list_items")
public class ShoppingListItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "product_id")
    private Long productId;

    @Column(nullable = false, length = 180)
    private String name;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal quantity = BigDecimal.ONE;

    @Column(nullable = false, length = 16)
    private String unit = "pzas";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private ProductCategory category = ProductCategory.DESPENSA;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private ShoppingItemSource source = ShoppingItemSource.MANUAL;

    @Column(name = "is_checked", nullable = false)
    private boolean checked = false;

    @Column(name = "added_by")
    private Long addedBy;

    @Column(name = "checked_by")
    private Long checkedBy;

    @Column(name = "checked_at")
    private OffsetDateTime checkedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public Long getId() { return id; }
    public Long getProductId() { return productId; }
    public void setProductId(Long productId) { this.productId = productId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getQuantity() { return quantity; }
    public void setQuantity(BigDecimal quantity) { this.quantity = quantity; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public ProductCategory getCategory() { return category; }
    public void setCategory(ProductCategory category) { this.category = category; }
    public ShoppingItemSource getSource() { return source; }
    public void setSource(ShoppingItemSource source) { this.source = source; }
    public boolean isChecked() { return checked; }
    public void setChecked(boolean checked) { this.checked = checked; }
    public Long getAddedBy() { return addedBy; }
    public void setAddedBy(Long addedBy) { this.addedBy = addedBy; }
    public Long getCheckedBy() { return checkedBy; }
    public void setCheckedBy(Long checkedBy) { this.checkedBy = checkedBy; }
    public OffsetDateTime getCheckedAt() { return checkedAt; }
    public void setCheckedAt(OffsetDateTime checkedAt) { this.checkedAt = checkedAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
