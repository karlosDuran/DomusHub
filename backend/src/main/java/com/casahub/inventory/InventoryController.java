package com.casahub.inventory;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/inventory")
public class InventoryController {

    private final InventoryService inventoryService;

    public InventoryController(InventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    @GetMapping
    public List<InventoryDtos.ProductResponse> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) ProductCategory category,
            @RequestParam(required = false) ProductLocation location,
            @RequestParam(required = false) Boolean lowStockOnly,
            @RequestParam(required = false) Integer expiringWithinDays
    ) {
        return inventoryService.list(search, category, location, lowStockOnly, expiringWithinDays);
    }

    @GetMapping("/summary")
    public InventoryDtos.InventorySummaryResponse summary() {
        return inventoryService.getSummary();
    }

    @GetMapping("/by-barcode/{code}")
    public InventoryDtos.ProductResponse byBarcode(@PathVariable String code) {
        return inventoryService.findByBarcode(code);
    }

    @GetMapping("/{id}")
    public InventoryDtos.ProductResponse getById(@PathVariable Long id) {
        return inventoryService.getById(id);
    }

    @PostMapping
    public ResponseEntity<InventoryDtos.ProductResponse> create(
            @Valid @RequestBody InventoryDtos.SaveProductRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(inventoryService.create(req, principal.getId()));
    }

    @PutMapping("/{id}")
    public InventoryDtos.ProductResponse update(
            @PathVariable Long id,
            @Valid @RequestBody InventoryDtos.SaveProductRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return inventoryService.update(id, req, principal.getId());
    }

    @PostMapping("/{id}/adjust")
    public InventoryDtos.AdjustInventoryResponse adjust(
            @PathVariable Long id,
            @Valid @RequestBody InventoryDtos.AdjustInventoryRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return inventoryService.adjust(id, req, principal.getId());
    }

    @GetMapping("/{id}/logs")
    public List<InventoryDtos.InventoryLogResponse> logs(@PathVariable Long id) {
        return inventoryService.listLogs(id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        inventoryService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
