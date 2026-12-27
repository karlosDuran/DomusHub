package com.casahub.receipt;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.YearMonth;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ReceiptService receiptService;

    public ExpenseController(ReceiptService receiptService) {
        this.receiptService = receiptService;
    }

    @GetMapping("/summary")
    public ReceiptDtos.ExpenseSummaryResponse summary(@RequestParam(required = false) String month) {
        YearMonth ym = (month == null || month.isBlank()) ? null : YearMonth.parse(month.trim());
        return receiptService.getExpenseSummary(ym);
    }

    @GetMapping("/price-history/{productId}")
    public ReceiptDtos.PriceHistoryResponse priceHistory(@PathVariable Long productId) {
        return receiptService.getPriceHistory(productId);
    }

    @GetMapping("/export.csv")
    public ResponseEntity<byte[]> exportCsv(@RequestParam(required = false) String month) {
        YearMonth ym = (month == null || month.isBlank()) ? null : YearMonth.parse(month.trim());
        String csv = receiptService.exportExpensesCsv(ym);
        String filename = ym != null ? "casahub-gastos-" + ym + ".csv" : "casahub-gastos-todos.csv";

        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .body(csv.getBytes(StandardCharsets.UTF_8));
    }
}
