package com.casahub.shopping;

import com.casahub.inventory.ProductCategory;
import com.casahub.task.TaskDtos;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public final class ShoppingDtos {
    private ShoppingDtos() {}

    public record ShoppingItemResponse(
            Long id,
            Long productId,
            String name,
            BigDecimal quantity,
            String unit,
            ProductCategory category,
            ShoppingItemSource source,
            boolean checked,
            TaskDtos.UserRef addedBy,
            TaskDtos.UserRef checkedBy,
            OffsetDateTime checkedAt,
            OffsetDateTime createdAt
    ) {}

    public record CreateShoppingItemRequest(
            Long productId,
            @NotBlank(message = "Escribe el nombre del artículo.")
            @Size(max = 180)
            String name,
            @DecimalMin(value = "0.01", message = "La cantidad debe ser mayor a 0.")
            BigDecimal quantity,
            @Size(max = 16)
            String unit,
            ProductCategory category,
            ShoppingItemSource source
    ) {}

    public record UpdateShoppingItemRequest(
            @NotBlank(message = "El nombre es obligatorio.")
            @Size(max = 180)
            String name,
            @DecimalMin(value = "0.01", message = "La cantidad debe ser mayor a 0.")
            BigDecimal quantity,
            @Size(max = 16)
            String unit,
            ProductCategory category
    ) {}

    public record ToggleShoppingItemRequest(
            Boolean checked
    ) {}

    public record CheckoutRequest(
            boolean addToInventory
    ) {}

    public record CheckoutResponse(
            int checkedOutCount,
            int inventoryUpdatedCount
    ) {}
}
