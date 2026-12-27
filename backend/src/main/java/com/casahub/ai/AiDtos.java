package com.casahub.ai;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class AiDtos {
    private AiDtos() {}

    public record AiModelInfo(
            String id,
            String ownedBy,
            String status,
            boolean loaded
    ) {}

    public record AiConfigDto(
            String visionModel,
            String agentModel,
            double visionTemperature,
            int visionTimeoutSec,
            String baseUrl
    ) {}

    public record UpdateAiConfigRequest(
            String visionModel,
            String agentModel,
            @DecimalMin("0.0") @DecimalMax("1.5") Double visionTemperature,
            @Min(15) @Max(600) Integer visionTimeoutSec
    ) {}

    public record AiModelsResponse(
            boolean online,
            String baseUrl,
            String error,
            List<AiModelInfo> models,
            AiConfigDto config
    ) {}

    public record AiQueueStatusResponse(
            boolean busy,
            int queueLength,
            String activeModel,
            String currentJob
    ) {}

    public record ExtractedItem(
            String rawTicketName,
            String normalizedName,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal subtotal,
            String suggestedUnit,
            String suggestedCategory
    ) {}

    public record ExtractedReceipt(
            String storeName,
            LocalDate purchaseDate,
            String category,
            BigDecimal totalAmount,
            List<ExtractedItem> items,
            String modelUsed,
            long latencyMs,
            int promptTokens,
            int completionTokens,
            double tokensPerSecond,
            String rawText,
            JsonNode rawJson
    ) {}

    public record BenchmarkMatchedItem(
            String rawTicketName,
            String normalizedName,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal subtotal,
            String suggestedUnit,
            Long matchedProductId,
            String matchedProductName,
            BigDecimal suggestedPackMultiplier,
            String matchSource
    ) {}

    public record BenchmarkReceiptResponse(
            String modelUsed,
            long latencyMs,
            int promptTokens,
            int completionTokens,
            double tokensPerSecond,
            String storeName,
            LocalDate purchaseDate,
            String category,
            BigDecimal totalAmount,
            List<BenchmarkMatchedItem> items,
            JsonNode rawJson,
            String rawText
    ) {}
}
