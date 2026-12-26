package com.casahub.inventory;

import com.casahub.task.TaskDtos;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public final class InventoryDtos {
    private InventoryDtos() {}

    public enum ExpiryStatus {
        NONE,
        OK,
        EXPIRING_SOON,
        EXPIRED
    }

    public record ProductResponse(
            Long id,
            String name,
            ProductCategory category,
            ProductLocation location,
            BigDecimal quantity,
            String unit,
            BigDecimal minStock,
            String barcode,
            LocalDate expiryDate,
            BigDecimal defaultPackMultiplier,
            String notes,
            boolean lowStock,
            ExpiryStatus expiryStatus,
            Long daysUntilExpiry,
            OffsetDateTime updatedAt
    ) {}

    public record SaveProductRequest(
            @NotBlank(message = "El nombre del producto es obligatorio.")
            @Size(max = 180)
            String name,
            @NotNull
            ProductCategory category,
            @NotNull
            ProductLocation location,
            @NotNull
            @DecimalMin(value = "0.00", message = "La cantidad no puede ser negativa.")
            BigDecimal quantity,
            @NotBlank
            @Size(max = 16)
            String unit,
            @NotNull
            @DecimalMin(value = "0.00", message = "El stock mínimo no puede ser negativo.")
            BigDecimal minStock,
            @Size(max = 80)
            String barcode,
            LocalDate expiryDate,
            @DecimalMin(value = "0.01", message = "El multiplicador debe ser mayor a 0.")
            BigDecimal defaultPackMultiplier,
            @Size(max = 2000)
            String notes
    ) {}

    public record AdjustInventoryRequest(
            @NotNull(message = "El ajuste (delta) es obligatorio.")
            BigDecimal delta,
            InventoryLogSource source,
            @Size(max = 280)
            String note,
            LocalDate expiryDate
    ) {}

    public record InventoryLogResponse(
            Long id,
            Long productId,
            TaskDtos.UserRef actor,
            BigDecimal delta,
            BigDecimal quantityAfter,
            InventoryLogSource source,
            Long referenceId,
            String note,
            OffsetDateTime createdAt
    ) {}

    public record AdjustInventoryResponse(
            ProductResponse product,
            InventoryLogResponse log,
            boolean addedToShoppingList
    ) {}

    public record InventorySummaryResponse(
            int totalProducts,
            int lowStockCount,
            int expiringWithin7DaysCount,
            int expiredCount,
            long shoppingPendingCount
    ) {}
}
