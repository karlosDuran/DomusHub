package com.casahub.shopping;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/shopping")
public class ShoppingController {

    private final ShoppingService shoppingService;

    public ShoppingController(ShoppingService shoppingService) {
        this.shoppingService = shoppingService;
    }

    @GetMapping
    public List<ShoppingDtos.ShoppingItemResponse> list() {
        return shoppingService.listAll();
    }

    @PostMapping
    public ResponseEntity<ShoppingDtos.ShoppingItemResponse> create(
            @Valid @RequestBody ShoppingDtos.CreateShoppingItemRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(shoppingService.create(req, principal.getId()));
    }

    @PutMapping("/{id}")
    public ShoppingDtos.ShoppingItemResponse update(
            @PathVariable Long id,
            @Valid @RequestBody ShoppingDtos.UpdateShoppingItemRequest req
    ) {
        return shoppingService.update(id, req);
    }

    @PatchMapping("/{id}/toggle")
    public ShoppingDtos.ShoppingItemResponse toggle(
            @PathVariable Long id,
            @RequestBody(required = false) ShoppingDtos.ToggleShoppingItemRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Boolean explicit = req == null ? null : req.checked();
        return shoppingService.toggle(id, explicit, principal.getId());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        shoppingService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/checkout-checked")
    public ShoppingDtos.CheckoutResponse checkoutChecked(
            @RequestBody(required = false) ShoppingDtos.CheckoutRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        boolean addToInventory = req != null && req.addToInventory();
        return shoppingService.checkoutChecked(addToInventory, principal.getId());
    }
}
