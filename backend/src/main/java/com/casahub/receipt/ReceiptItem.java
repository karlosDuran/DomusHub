package com.casahub.receipt;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "receipt_items")
public class ReceiptItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "receipt_id", nullable = false)
    private Long receiptId;

    @Column(name = "raw_ticket_name", nullable = false, length = 220)
    private String rawTicketName;

    @Column(name = "normalized_name", nullable = false, length = 200)
    private String normalizedName;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal quantity = BigDecimal.ONE;

    @Column(name = "pack_multiplier", nullable = false, precision = 10, scale = 2)
    private BigDecimal packMultiplier = BigDecimal.ONE;

    @Column(name = "unit_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitPrice = BigDecimal.ZERO;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Column(name = "added_to_inventory", nullable = false)
    private boolean addedToInventory = false;

    @Column(name = "product_id")
    private Long productId;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    public Long getId() { return id; }
    public Long getReceiptId() { return receiptId; }
    public void setReceiptId(Long receiptId) { this.receiptId = receiptId; }
    public String getRawTicketName() { return rawTicketName; }
    public void setRawTicketName(String rawTicketName) { this.rawTicketName = rawTicketName; }
    public String getNormalizedName() { return normalizedName; }
    public void setNormalizedName(String normalizedName) { this.normalizedName = normalizedName; }
    public BigDecimal getQuantity() { return quantity; }
    public void setQuantity(BigDecimal quantity) { this.quantity = quantity; }
    public BigDecimal getPackMultiplier() { return packMultiplier; }
    public void setPackMultiplier(BigDecimal packMultiplier) { this.packMultiplier = packMultiplier; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public BigDecimal getSubtotal() { return subtotal; }
    public void setSubtotal(BigDecimal subtotal) { this.subtotal = subtotal; }
    public boolean isAddedToInventory() { return addedToInventory; }
    public void setAddedToInventory(boolean addedToInventory) { this.addedToInventory = addedToInventory; }
    public Long getProductId() { return productId; }
    public void setProductId(Long productId) { this.productId = productId; }
    public LocalDate getExpiryDate() { return expiryDate; }
    public void setExpiryDate(LocalDate expiryDate) { this.expiryDate = expiryDate; }
}
