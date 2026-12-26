package com.casahub.inventory;

import com.casahub.CasaHubApplication;
import com.casahub.common.BusinessRuleException;
import com.casahub.shopping.ShoppingItemSource;
import com.casahub.shopping.ShoppingListItem;
import com.casahub.shopping.ShoppingListItemRepository;
import com.casahub.task.TaskDtos;
import com.casahub.task.TaskMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class InventoryService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);
    private static final Set<String> ALLOWED_UNITS = Set.of("pzas", "kg", "g", "L", "ml", "paq");
    private static final int EXPIRING_SOON_DAYS = 7;

    private final ProductRepository productRepository;
    private final InventoryLogRepository logRepository;
    private final ShoppingListItemRepository shoppingRepository;
    private final TaskMapper taskMapper;

    public InventoryService(
            ProductRepository productRepository,
            InventoryLogRepository logRepository,
            ShoppingListItemRepository shoppingRepository,
            TaskMapper taskMapper
    ) {
        this.productRepository = productRepository;
        this.logRepository = logRepository;
        this.shoppingRepository = shoppingRepository;
        this.taskMapper = taskMapper;
    }

    @Transactional(readOnly = true)
    public List<InventoryDtos.ProductResponse> list(
            String search,
            ProductCategory category,
            ProductLocation location,
            Boolean lowStockOnly,
            Integer expiringWithinDays
    ) {
        LocalDate today = LocalDate.now(MERIDA_ZONE);
        String q = (search == null || search.isBlank()) ? null : search.trim().toLowerCase(Locale.ROOT);
        LocalDate expiryCutoff = expiringWithinDays != null ? today.plusDays(expiringWithinDays) : null;

        return productRepository.findAllByOrderByNameAsc().stream()
                .filter(p -> q == null
                        || p.getName().toLowerCase(Locale.ROOT).contains(q)
                        || (p.getBarcode() != null && p.getBarcode().toLowerCase(Locale.ROOT).contains(q))
                        || (p.getNotes() != null && p.getNotes().toLowerCase(Locale.ROOT).contains(q)))
                .filter(p -> category == null || p.getCategory() == category)
                .filter(p -> location == null || p.getLocation() == location)
                .filter(p -> !Boolean.TRUE.equals(lowStockOnly) || isLowStock(p))
                .filter(p -> expiryCutoff == null || (p.getExpiryDate() != null && !p.getExpiryDate().isAfter(expiryCutoff)))
                .map(p -> toResponse(p, today))
                .toList();
    }

    @Transactional(readOnly = true)
    public InventoryDtos.InventorySummaryResponse getSummary() {
        LocalDate today = LocalDate.now(MERIDA_ZONE);
        LocalDate soonCutoff = today.plusDays(EXPIRING_SOON_DAYS);
        List<Product> all = productRepository.findAll();

        int lowStock = 0;
        int expiring = 0;
        int expired = 0;

        for (Product p : all) {
            if (isLowStock(p)) lowStock++;
            if (p.getExpiryDate() != null) {
                if (p.getExpiryDate().isBefore(today)) {
                    expired++;
                } else if (!p.getExpiryDate().isAfter(soonCutoff)) {
                    expiring++;
                }
            }
        }

        long shoppingPending = shoppingRepository.countByCheckedFalse();
        return new InventoryDtos.InventorySummaryResponse(all.size(), lowStock, expiring, expired, shoppingPending);
    }

    @Transactional(readOnly = true)
    public InventoryDtos.ProductResponse getById(Long id) {
        Product p = productRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Producto no encontrado."));
        return toResponse(p, LocalDate.now(MERIDA_ZONE));
    }

    @Transactional(readOnly = true)
    public InventoryDtos.ProductResponse findByBarcode(String rawCode) {
        String code = normalizeBarcode(rawCode);
        if (code == null) {
            throw new BusinessRuleException("INVALID_BARCODE", "Código de barras inválido.");
        }
        Product p = productRepository.findByBarcode(code)
                .orElseThrow(() -> new NoSuchElementException("Producto no encontrado para el código " + code));
        return toResponse(p, LocalDate.now(MERIDA_ZONE));
    }

    @Transactional
    public InventoryDtos.ProductResponse create(InventoryDtos.SaveProductRequest req, Long actorUserId) {
        String unit = validateUnit(req.unit());
        String barcode = normalizeBarcode(req.barcode());
        if (barcode != null && productRepository.existsByBarcode(barcode)) {
            throw new BusinessRuleException("BARCODE_DUPLICATE", "Ya existe un producto con el código de barras " + barcode + ".");
        }

        OffsetDateTime now = OffsetDateTime.now(MERIDA_ZONE);
        Product p = new Product();
        p.setName(req.name().trim());
        p.setCategory(req.category());
        p.setLocation(req.location());
        p.setQuantity(scale2(req.quantity()));
        p.setUnit(unit);
        p.setMinStock(scale2(req.minStock()));
        p.setBarcode(barcode);
        p.setExpiryDate(req.expiryDate());
        p.setDefaultPackMultiplier(req.defaultPackMultiplier() != null ? scale2(req.defaultPackMultiplier()) : BigDecimal.ONE);
        p.setNotes(trimToNull(req.notes()));
        p.setUpdatedAt(now);

        Product saved = productRepository.save(p);

        if (saved.getQuantity().compareTo(BigDecimal.ZERO) > 0) {
            logRepository.save(new InventoryLog(
                    saved.getId(),
                    actorUserId,
                    saved.getQuantity(),
                    saved.getQuantity(),
                    barcode != null ? InventoryLogSource.BARCODE : InventoryLogSource.MANUAL,
                    null,
                    "Alta inicial en inventario"
            ));
        }

        triggerAutoShoppingIfLowStock(saved, actorUserId);
        return toResponse(saved, LocalDate.now(MERIDA_ZONE));
    }

    @Transactional
    public InventoryDtos.ProductResponse update(Long id, InventoryDtos.SaveProductRequest req, Long actorUserId) {
        Product p = productRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Producto no encontrado."));

        String unit = validateUnit(req.unit());
        String barcode = normalizeBarcode(req.barcode());
        if (barcode != null && productRepository.existsByBarcodeAndIdNot(barcode, id)) {
            throw new BusinessRuleException("BARCODE_DUPLICATE", "Ya existe otro producto con el código de barras " + barcode + ".");
        }

        BigDecimal prevQty = p.getQuantity();
        BigDecimal nextQty = scale2(req.quantity());

        p.setName(req.name().trim());
        p.setCategory(req.category());
        p.setLocation(req.location());
        p.setQuantity(nextQty);
        p.setUnit(unit);
        p.setMinStock(scale2(req.minStock()));
        p.setBarcode(barcode);
        p.setExpiryDate(req.expiryDate());
        if (req.defaultPackMultiplier() != null) {
            p.setDefaultPackMultiplier(scale2(req.defaultPackMultiplier()));
        }
        p.setNotes(trimToNull(req.notes()));
        p.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));

        Product saved = productRepository.save(p);

        BigDecimal diff = nextQty.subtract(prevQty);
        if (diff.compareTo(BigDecimal.ZERO) != 0) {
            logRepository.save(new InventoryLog(
                    saved.getId(),
                    actorUserId,
                    diff,
                    nextQty,
                    InventoryLogSource.MANUAL,
                    null,
                    "Actualización manual de stock"
            ));
        }

        triggerAutoShoppingIfLowStock(saved, actorUserId);
        return toResponse(saved, LocalDate.now(MERIDA_ZONE));
    }

    @Transactional
    public InventoryDtos.AdjustInventoryResponse adjust(Long id, InventoryDtos.AdjustInventoryRequest req, Long actorUserId) {
        Product p = productRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Producto no encontrado."));

        BigDecimal prevQty = p.getQuantity();
        BigDecimal rawNext = prevQty.add(req.delta());
        BigDecimal nextQty = rawNext.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : scale2(rawNext);
        BigDecimal actualDelta = scale2(nextQty.subtract(prevQty));

        p.setQuantity(nextQty);
        if (req.expiryDate() != null) {
            p.setExpiryDate(req.expiryDate());
        }
        p.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        Product saved = productRepository.save(p);

        InventoryLogSource source = req.source() == null ? InventoryLogSource.MANUAL : req.source();
        InventoryLog savedLog = logRepository.save(new InventoryLog(
                saved.getId(),
                actorUserId,
                actualDelta,
                nextQty,
                source,
                null,
                trimToNull(req.note())
        ));

        boolean addedToShopping = triggerAutoShoppingIfLowStock(saved, actorUserId);

        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        return new InventoryDtos.AdjustInventoryResponse(
                toResponse(saved, LocalDate.now(MERIDA_ZONE)),
                toLogResponse(savedLog, users),
                addedToShopping
        );
    }

    @Transactional
    public void delete(Long id) {
        if (!productRepository.existsById(id)) {
            throw new NoSuchElementException("Producto no encontrado.");
        }
        productRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public List<InventoryDtos.InventoryLogResponse> listLogs(Long productId) {
        if (!productRepository.existsById(productId)) {
            throw new NoSuchElementException("Producto no encontrado.");
        }
        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        return logRepository.findTop50ByProductIdOrderByCreatedAtDesc(productId).stream()
                .map(l -> toLogResponse(l, users))
                .toList();
    }

    @Transactional
    public boolean triggerAutoShoppingIfLowStock(Product product, Long actorUserId) {
        if (!isLowStock(product)) {
            return false;
        }
        if (shoppingRepository.existsByProductIdAndCheckedFalse(product.getId())) {
            return false;
        }

        BigDecimal missing = product.getMinStock().subtract(product.getQuantity());
        BigDecimal suggested = missing.compareTo(BigDecimal.ONE) > 0 ? missing : BigDecimal.ONE;

        ShoppingListItem item = new ShoppingListItem();
        item.setProductId(product.getId());
        item.setName(product.getName());
        item.setQuantity(scale2(suggested));
        item.setUnit(product.getUnit());
        item.setCategory(product.getCategory());
        item.setSource(ShoppingItemSource.AUTO_LOW_STOCK);
        item.setChecked(false);
        item.setAddedBy(actorUserId);
        shoppingRepository.save(item);
        return true;
    }

    public InventoryDtos.ProductResponse toResponse(Product p, LocalDate today) {
        Long daysUntil = p.getExpiryDate() == null ? null : ChronoUnit.DAYS.between(today, p.getExpiryDate());
        InventoryDtos.ExpiryStatus expiryStatus;
        if (daysUntil == null) {
            expiryStatus = InventoryDtos.ExpiryStatus.NONE;
        } else if (daysUntil < 0) {
            expiryStatus = InventoryDtos.ExpiryStatus.EXPIRED;
        } else if (daysUntil <= EXPIRING_SOON_DAYS) {
            expiryStatus = InventoryDtos.ExpiryStatus.EXPIRING_SOON;
        } else {
            expiryStatus = InventoryDtos.ExpiryStatus.OK;
        }

        return new InventoryDtos.ProductResponse(
                p.getId(),
                p.getName(),
                p.getCategory(),
                p.getLocation(),
                p.getQuantity(),
                p.getUnit(),
                p.getMinStock(),
                p.getBarcode(),
                p.getExpiryDate(),
                p.getDefaultPackMultiplier(),
                p.getNotes(),
                isLowStock(p),
                expiryStatus,
                daysUntil,
                p.getUpdatedAt()
        );
    }

    private InventoryDtos.InventoryLogResponse toLogResponse(InventoryLog l, Map<Long, TaskDtos.UserRef> users) {
        return new InventoryDtos.InventoryLogResponse(
                l.getId(),
                l.getProductId(),
                l.getUserId() == null ? null : users.get(l.getUserId()),
                l.getDelta(),
                l.getQuantityAfter(),
                l.getSource(),
                l.getReferenceId(),
                l.getNote(),
                l.getCreatedAt()
        );
    }

    private boolean isLowStock(Product p) {
        return p.getQuantity().compareTo(p.getMinStock()) <= 0;
    }

    private String validateUnit(String unit) {
        String clean = unit == null ? "" : unit.trim();
        if (!ALLOWED_UNITS.contains(clean)) {
            throw new BusinessRuleException("INVALID_UNIT", "Unidad no permitida: " + clean + ". Usa pzas, kg, g, L, ml o paq.");
        }
        return clean;
    }

    private String normalizeBarcode(String raw) {
        if (raw == null) return null;
        String clean = raw.trim();
        return clean.isEmpty() ? null : clean;
    }

    private BigDecimal scale2(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v.setScale(2, RoundingMode.HALF_UP);
    }

    private String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
