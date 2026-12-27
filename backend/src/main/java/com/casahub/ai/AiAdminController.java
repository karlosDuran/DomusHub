package com.casahub.ai;

import com.casahub.common.BusinessRuleException;
import com.casahub.receipt.ReceiptMatcherService;
import com.casahub.receipt.ReceiptMode;
import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

@RestController
public class AiAdminController {

    private final LocalAiService localAiService;
    private final ReceiptMatcherService matcherService;

    public AiAdminController(LocalAiService localAiService, ReceiptMatcherService matcherService) {
        this.localAiService = localAiService;
        this.matcherService = matcherService;
    }

    @GetMapping("/api/ai/queue-status")
    public AiDtos.AiQueueStatusResponse queueStatus() {
        return localAiService.getQueueStatus();
    }

    @GetMapping("/api/admin/ai/models")
    @PreAuthorize("hasRole('ADMIN')")
    public AiDtos.AiModelsResponse listModels() {
        return localAiService.listModels();
    }

    @PutMapping("/api/admin/ai/config")
    @PreAuthorize("hasRole('ADMIN')")
    public AiDtos.AiConfigDto updateConfig(
            @Valid @RequestBody AiDtos.UpdateAiConfigRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return localAiService.updateConfig(req, principal.getId());
    }

    /**
     * AI Lab benchmark endpoint: runs receipt vision extraction against any chosen local model
     * and returns timing, tok/s, matched items and raw JSON WITHOUT persisting anything to PostgreSQL.
     */
    @PostMapping(value = "/api/admin/ai/benchmark-receipt", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public AiDtos.BenchmarkReceiptResponse benchmarkReceipt(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "model", required = false) String model,
            @RequestParam(value = "mode", defaultValue = "INVENTORY_PURCHASE") ReceiptMode mode
    ) {
        if (file == null || file.isEmpty()) {
            throw new BusinessRuleException("EMPTY_FILE", "Selecciona una imagen de ticket para probar.");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new BusinessRuleException("READ_ERROR", "No se pudo leer la imagen subida.");
        }

        AiDtos.ExtractedReceipt extracted = localAiService.extractReceipt(bytes, mode, model);

        List<AiDtos.BenchmarkMatchedItem> matched = extracted.items().stream().map(it -> {
            ReceiptMatcherService.MatchResult m = matcherService.match(it.rawTicketName(), it.normalizedName());
            return new AiDtos.BenchmarkMatchedItem(
                    it.rawTicketName(),
                    it.normalizedName(),
                    it.quantity(),
                    it.unitPrice(),
                    it.subtotal(),
                    m.productId() != null ? m.unit() : it.suggestedUnit(),
                    m.productId(),
                    m.productName(),
                    m.packMultiplier(),
                    m.matchSource()
            );
        }).toList();

        return new AiDtos.BenchmarkReceiptResponse(
                extracted.modelUsed(),
                extracted.latencyMs(),
                extracted.promptTokens(),
                extracted.completionTokens(),
                extracted.tokensPerSecond(),
                extracted.storeName(),
                extracted.purchaseDate(),
                extracted.category(),
                extracted.totalAmount(),
                matched,
                extracted.rawJson(),
                extracted.rawText()
        );
    }
}
