package com.casahub.receipt;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.YearMonth;
import java.util.List;

@RestController
@RequestMapping("/api/receipts")
public class ReceiptController {

    private final ReceiptService receiptService;

    public ReceiptController(ReceiptService receiptService) {
        this.receiptService = receiptService;
    }

    @PostMapping(value = "/scan", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ReceiptDtos.ScanReceiptResponse scan(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "mode", defaultValue = "INVENTORY_PURCHASE") ReceiptMode mode,
            @RequestParam(value = "model", required = false) String modelOverride
    ) {
        return receiptService.scanReceipt(file, mode, modelOverride);
    }

    @PostMapping("/confirm")
    public ResponseEntity<ReceiptDtos.ConfirmReceiptResponse> confirm(
            @Valid @RequestBody ReceiptDtos.ConfirmReceiptRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(receiptService.confirmReceipt(req, principal.getId()));
    }

    @GetMapping
    public List<ReceiptDtos.ReceiptResponse> list(
            @RequestParam(required = false) String month,
            @RequestParam(required = false) Long paidByUserId,
            @RequestParam(required = false) String category
    ) {
        YearMonth ym = (month == null || month.isBlank()) ? null : YearMonth.parse(month.trim());
        return receiptService.listReceipts(ym, paidByUserId, category);
    }

    @GetMapping("/{id}")
    public ReceiptDtos.ReceiptResponse getById(@PathVariable Long id) {
        return receiptService.getReceipt(id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        receiptService.deleteReceipt(id);
        return ResponseEntity.noContent().build();
    }
}
