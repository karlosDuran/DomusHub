package com.casahub.receipt;

import com.casahub.inventory.ProductCategory;
import com.casahub.inventory.ProductLocation;
import com.casahub.task.TaskDtos;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class ReceiptDtos {
    private ReceiptDtos() {}

    public record ScanItemDraft(
            String rawTicketName,
            String normalizedName,
            BigDecimal quantity,
            BigDecimal packMultiplier,
            BigDecimal unitPrice,
            BigDecimal subtotal,
            boolean addToInventory,
            Long matchedProductId,
            String matchedProductName,
            String matchSource,
            ProductLocation location,
            ProductCategory productCategory,
            String unit,
            LocalDate expiryDate
    ) {}

    public record ScanReceiptResponse(
            ReceiptMode mode,
            String photoPath,
            String photoUrl,
            String modelUsed,
            long latencyMs,
            double tokensPerSecond,
            String storeName,
            LocalDate purchaseDate,
            String category,
            BigDecimal totalAmount,
            JsonNode rawAiJson,
            List<ScanItemDraft> items
    ) {}

    public record ConfirmItemRequest(
            @NotBlank @Size(max = 220) String rawTicketName,
            @NotBlank @Size(max = 200) String normalizedName,
            @NotNull @DecimalMin("0.01") BigDecimal quantity,
            @DecimalMin("0.01") BigDecimal packMultiplier,
            @DecimalMin("0.00") BigDecimal unitPrice,
            @DecimalMin("0.00") BigDecimal subtotal,
            boolean addToInventory,
            Long productId,
            ProductLocation location,
            ProductCategory productCategory,
            String unit,
            LocalDate expiryDate
    ) {}

    public record ConfirmReceiptRequest(
            @NotNull ReceiptMode mode,
            @NotBlank @Size(max = 160) String storeName,
            @NotBlank @Size(max = 48) String category,
            @NotNull LocalDate purchaseDate,
            @NotNull @DecimalMin("0.00") BigDecimal totalAmount,
            Long paidByUserId,
            @Size(max = 300) String photoPath,
            @Size(max = 120) String modelUsed,
            JsonNode rawAiJson,
            @Size(max = 2000) String notes,
            @Valid List<ConfirmItemRequest> items
    ) {}

    public record ReceiptItemResponse(
            Long id,
            String rawTicketName,
            String normalizedName,
            BigDecimal quantity,
            BigDecimal packMultiplier,
            BigDecimal unitPrice,
            BigDecimal subtotal,
            boolean addedToInventory,
            Long productId,
            LocalDate expiryDate
    ) {}

    public record ReceiptResponse(
            Long id,
            ReceiptMode mode,
            String storeName,
            String category,
            LocalDate purchaseDate,
            BigDecimal totalAmount,
            TaskDtos.UserRef paidBy,
            String photoPath,
            String photoUrl,
            String modelUsed,
            String notes,
            TaskDtos.UserRef createdBy,
            OffsetDateTime createdAt,
            int itemCount,
            List<ReceiptItemResponse> items
    ) {}

    public record ConfirmReceiptResponse(
            ReceiptResponse receipt,
            int inventoryUpdatedCount,
            int aliasesLearnedCount
    ) {}

    public record PersonSpendRow(
            TaskDtos.UserRef user,
            BigDecimal totalAmount,
            int receiptCount
    ) {}

    public record NamedSpendRow(
            String name,
            BigDecimal totalAmount,
            int receiptCount
    ) {}

    public record MonthlyTrendPoint(
            String month,
            String label,
            BigDecimal totalAmount
    ) {}

    public record ExpenseSummaryResponse(
            String month,
            BigDecimal totalAmount,
            int receiptCount,
            List<PersonSpendRow> byPerson,
            List<NamedSpendRow> byCategory,
            List<NamedSpendRow> byStore,
            List<MonthlyTrendPoint> monthlyTrend
    ) {}

    public record PriceHistoryEntry(
            Long receiptId,
            LocalDate purchaseDate,
            String storeName,
            BigDecimal quantity,
            BigDecimal packMultiplier,
            BigDecimal unitPrice,
            BigDecimal effectiveUnitPrice,
            BigDecimal subtotal
    ) {}

    public record StorePriceSummary(
            String storeName,
            BigDecimal latestPrice,
            BigDecimal minPrice,
            BigDecimal avgPrice,
            int purchases
    ) {}

    public record PriceHistoryResponse(
            Long productId,
            String productName,
            String unit,
            BigDecimal latestPrice,
            BigDecimal averagePrice,
            String cheapestStore,
            List<StorePriceSummary> byStore,
            List<PriceHistoryEntry> entries
    ) {}
}
