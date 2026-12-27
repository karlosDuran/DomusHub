package com.casahub.bill;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/bills")
public class BillController {

    private final BillService billService;

    public BillController(BillService billService) {
        this.billService = billService;
    }

    @GetMapping
    public List<BillDtos.BillResponse> list() {
        return billService.listAll();
    }

    @GetMapping("/cfe-monitor")
    public BillDtos.CfeMonitorResponse cfeMonitor() {
        return billService.getCfeMonitor();
    }

    @GetMapping("/{id}/payments")
    public List<BillDtos.BillPaymentResponse> payments(@PathVariable Long id) {
        return billService.listPayments(id);
    }

    @PostMapping
    public ResponseEntity<BillDtos.BillResponse> create(@Valid @RequestBody BillDtos.SaveBillRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(billService.create(req));
    }

    @PutMapping("/{id}")
    public BillDtos.BillResponse update(
            @PathVariable Long id,
            @Valid @RequestBody BillDtos.SaveBillRequest req
    ) {
        return billService.update(id, req);
    }

    @PostMapping("/{id}/pay")
    public ResponseEntity<BillDtos.PayBillResponse> pay(
            @PathVariable Long id,
            @Valid @RequestBody BillDtos.PayBillRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(billService.registerPayment(id, req, principal.getId()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        billService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
