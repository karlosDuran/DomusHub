package com.casahub.shopping;

import com.casahub.CasaHubApplication;
import com.casahub.inventory.*;
import com.casahub.task.TaskDtos;
import com.casahub.task.TaskMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

@Service
public class ShoppingService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);

    private final ShoppingListItemRepository shoppingRepository;
    private final ProductRepository productRepository;
    private final InventoryLogRepository inventoryLogRepository;
    private final TaskMapper taskMapper;

    public ShoppingService(
            ShoppingListItemRepository shoppingRepository,
            ProductRepository productRepository,
            InventoryLogRepository inventoryLogRepository,
            TaskMapper taskMapper
    ) {
        this.shoppingRepository = shoppingRepository;
        this.productRepository = productRepository;
        this.inventoryLogRepository = inventoryLogRepository;
        this.taskMapper = taskMapper;
    }

    @Transactional(readOnly = true)
    public List<ShoppingDtos.ShoppingItemResponse> listAll() {
        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        return shoppingRepository.findAllByOrderByCheckedAscCategoryAscCreatedAtDesc().stream()
                .map(item -> toResponse(item, users))
                .toList();
    }

    @Transactional
    public ShoppingDtos.ShoppingItemResponse create(ShoppingDtos.CreateShoppingItemRequest req, Long actorUserId) {
        BigDecimal qty = req.quantity() == null
                ? BigDecimal.ONE
                : req.quantity().setScale(2, RoundingMode.HALF_UP);

        // If linked to a product that already has an open shopping entry, increment quantity instead of duplicating
        if (req.productId() != null) {
            var existingOpt = shoppingRepository.findFirstByProductIdAndCheckedFalse(req.productId());
            if (existingOpt.isPresent()) {
                ShoppingListItem existing = existingOpt.get();
                existing.setQuantity(existing.getQuantity().add(qty).setScale(2, RoundingMode.HALF_UP));
                ShoppingListItem saved = shoppingRepository.save(existing);
                return toResponse(saved, taskMapper.loadUserRefMap());
            }
        }

        ShoppingListItem item = new ShoppingListItem();
        item.setProductId(req.productId());
        item.setName(req.name().trim());
        item.setQuantity(qty);
        item.setUnit((req.unit() == null || req.unit().isBlank()) ? "pzas" : req.unit().trim());
        item.setCategory(req.category() == null ? ProductCategory.DESPENSA : req.category());
        item.setSource(req.source() == null ? ShoppingItemSource.MANUAL : req.source());
        item.setChecked(false);
        item.setAddedBy(actorUserId);

        ShoppingListItem saved = shoppingRepository.save(item);
        return toResponse(saved, taskMapper.loadUserRefMap());
    }

    @Transactional
    public ShoppingDtos.ShoppingItemResponse update(Long id, ShoppingDtos.UpdateShoppingItemRequest req) {
        ShoppingListItem item = shoppingRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Artículo no encontrado en la lista."));

        item.setName(req.name().trim());
        if (req.quantity() != null) {
            item.setQuantity(req.quantity().setScale(2, RoundingMode.HALF_UP));
        }
        if (req.unit() != null && !req.unit().isBlank()) {
            item.setUnit(req.unit().trim());
        }
        if (req.category() != null) {
            item.setCategory(req.category());
        }

        ShoppingListItem saved = shoppingRepository.save(item);
        return toResponse(saved, taskMapper.loadUserRefMap());
    }

    @Transactional
    public ShoppingDtos.ShoppingItemResponse toggle(Long id, Boolean explicitChecked, Long actorUserId) {
        ShoppingListItem item = shoppingRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Artículo no encontrado en la lista."));

        boolean next = explicitChecked != null ? explicitChecked : !item.isChecked();
        item.setChecked(next);
        if (next) {
            item.setCheckedBy(actorUserId);
            item.setCheckedAt(OffsetDateTime.now(MERIDA_ZONE));
        } else {
            item.setCheckedBy(null);
            item.setCheckedAt(null);
        }

        ShoppingListItem saved = shoppingRepository.save(item);
        return toResponse(saved, taskMapper.loadUserRefMap());
    }

    @Transactional
    public void delete(Long id) {
        if (!shoppingRepository.existsById(id)) {
            throw new NoSuchElementException("Artículo no encontrado en la lista.");
        }
        shoppingRepository.deleteById(id);
    }

    @Transactional
    public ShoppingDtos.CheckoutResponse checkoutChecked(boolean addToInventory, Long actorUserId) {
        List<ShoppingListItem> checkedItems = shoppingRepository.findByCheckedTrue();
        if (checkedItems.isEmpty()) {
            return new ShoppingDtos.CheckoutResponse(0, 0);
        }

        OffsetDateTime now = OffsetDateTime.now(MERIDA_ZONE);
        int inventoryUpdated = 0;

        if (addToInventory) {
            for (ShoppingListItem item : checkedItems) {
                if (item.getProductId() == null) continue;
                var productOpt = productRepository.findById(item.getProductId());
                if (productOpt.isEmpty()) continue;

                Product product = productOpt.get();
                BigDecimal delta = item.getQuantity().setScale(2, RoundingMode.HALF_UP);
                BigDecimal nextQty = product.getQuantity().add(delta).setScale(2, RoundingMode.HALF_UP);

                product.setQuantity(nextQty);
                product.setUpdatedAt(now);
                productRepository.save(product);

                inventoryLogRepository.save(new InventoryLog(
                        product.getId(),
                        actorUserId,
                        delta,
                        nextQty,
                        InventoryLogSource.SHOPPING,
                        item.getId(),
                        "Compra registrada desde Lista de Compras"
                ));
                inventoryUpdated++;
            }
        }

        int totalCheckedOut = checkedItems.size();
        shoppingRepository.deleteAll(checkedItems);
        return new ShoppingDtos.CheckoutResponse(totalCheckedOut, inventoryUpdated);
    }

    private ShoppingDtos.ShoppingItemResponse toResponse(ShoppingListItem item, Map<Long, TaskDtos.UserRef> users) {
        return new ShoppingDtos.ShoppingItemResponse(
                item.getId(),
                item.getProductId(),
                item.getName(),
                item.getQuantity(),
                item.getUnit(),
                item.getCategory(),
                item.getSource(),
                item.isChecked(),
                item.getAddedBy() == null ? null : users.get(item.getAddedBy()),
                item.getCheckedBy() == null ? null : users.get(item.getCheckedBy()),
                item.getCheckedAt(),
                item.getCreatedAt()
        );
    }
}
