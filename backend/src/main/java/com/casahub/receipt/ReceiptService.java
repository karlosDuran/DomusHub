package com.casahub.receipt;

import com.casahub.CasaHubApplication;
import com.casahub.ai.AiDtos;
import com.casahub.ai.LocalAiService;
import com.casahub.common.BusinessRuleException;
import com.casahub.common.ImageStorageService;
import com.casahub.inventory.*;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import com.casahub.task.TaskDtos;
import com.casahub.task.TaskMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.*;

@Service
public class ReceiptService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);
    private static final Set<String> VALID_UNITS = Set.of("pzas", "kg", "g", "L", "ml", "paq");
    private static final String[] SHORT_MONTHS_ES = {
            "Ene", "Feb", "Mar", "Abr", "May", "Jun",
            "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
    };

    private final ReceiptRepository receiptRepository;
    private final ReceiptItemRepository itemRepository;
    private final ProductRepository productRepository;
    private final InventoryLogRepository inventoryLogRepository;
    private final UserRepository userRepository;
    private final ImageStorageService imageStorageService;
    private final LocalAiService localAiService;
    private final ReceiptMatcherService matcherService;
    private final TaskMapper taskMapper;

    public ReceiptService(
            ReceiptRepository receiptRepository,
            ReceiptItemRepository itemRepository,
            ProductRepository productRepository,
            InventoryLogRepository inventoryLogRepository,
            UserRepository userRepository,
            ImageStorageService imageStorageService,
            LocalAiService localAiService,
            ReceiptMatcherService matcherService,
            TaskMapper taskMapper
    ) {
        this.receiptRepository = receiptRepository;
        this.itemRepository = itemRepository;
        this.productRepository = productRepository;
        this.inventoryLogRepository = inventoryLogRepository;
        this.userRepository = userRepository;
        this.imageStorageService = imageStorageService;
        this.localAiService = localAiService;
        this.matcherService = matcherService;
        this.taskMapper = taskMapper;
    }

    public ReceiptDtos.ScanReceiptResponse scanReceipt(
            MultipartFile file,
            ReceiptMode mode,
            String modelOverride
    ) {
        if (file == null || file.isEmpty()) {
            throw new BusinessRuleException("EMPTY_FILE", "Selecciona una foto del recibo o ticket.");
        }

        byte[] rawBytes;
        try {
            rawBytes = file.getBytes();
        } catch (IOException e) {
            throw new BusinessRuleException("READ_ERROR", "No se pudo leer la foto del recibo.");
        }

        // Store normalized compressed image first so confirmation can reference it
        ImageStorageService.StoredImage stored = imageStorageService.store(file, "receipts");

        AiDtos.ExtractedReceipt extracted = localAiService.extractReceipt(rawBytes, mode, modelOverride);

        boolean defaultAddToInventory = (mode == ReceiptMode.INVENTORY_PURCHASE);
        List<ReceiptDtos.ScanItemDraft> drafts = extracted.items().stream().map(it -> {
            ReceiptMatcherService.MatchResult match = matcherService.match(it.rawTicketName(), it.normalizedName());
            ProductCategory cat = match.productId() != null
                    ? match.category()
                    : parseProductCategory(it.suggestedCategory());
            String unit = match.productId() != null ? match.unit() : safeUnit(it.suggestedUnit());

            return new ReceiptDtos.ScanItemDraft(
                    it.rawTicketName(),
                    it.normalizedName(),
                    it.quantity(),
                    match.packMultiplier(),
                    it.unitPrice(),
                    it.subtotal(),
                    defaultAddToInventory,
                    match.productId(),
                    match.productName(),
                    match.matchSource(),
                    match.location(),
                    cat,
                    unit,
                    null
            );
        }).toList();

        return new ReceiptDtos.ScanReceiptResponse(
                mode,
                stored.relativePath(),
                stored.url(),
                extracted.modelUsed(),
                extracted.latencyMs(),
                extracted.tokensPerSecond(),
                extracted.storeName(),
                extracted.purchaseDate(),
                extracted.category(),
                extracted.totalAmount(),
                extracted.rawJson(),
                drafts
        );
    }

    @Transactional
    public ReceiptDtos.ConfirmReceiptResponse confirmReceipt(ReceiptDtos.ConfirmReceiptRequest req, Long actorUserId) {
        OffsetDateTime now = OffsetDateTime.now(MERIDA_ZONE);
        Long payerId = req.paidByUserId() != null ? req.paidByUserId() : actorUserId;

        Receipt receipt = new Receipt();
        receipt.setMode(req.mode());
        receipt.setStoreName(req.storeName().trim());
        receipt.setCategory(req.category().trim());
        receipt.setPurchaseDate(req.purchaseDate());
        receipt.setTotalAmount(scale2(req.totalAmount()));
        receipt.setPaidByUserId(payerId);
        receipt.setPhotoPath(trimToNull(req.photoPath()));
        receipt.setModelUsed(trimToNull(req.modelUsed()));
        receipt.setRawAiJson(req.rawAiJson());
        receipt.setNotes(trimToNull(req.notes()));
        receipt.setCreatedBy(actorUserId);

        Receipt savedReceipt = receiptRepository.save(receipt);

        int inventoryUpdated = 0;
        int aliasesLearned = 0;
        List<ReceiptItem> savedItems = new ArrayList<>();

        List<ReceiptDtos.ConfirmItemRequest> itemReqs = req.items() == null ? List.of() : req.items();
        for (ReceiptDtos.ConfirmItemRequest ir : itemReqs) {
            BigDecimal qty = scale2(ir.quantity());
            BigDecimal mult = (ir.packMultiplier() == null || ir.packMultiplier().compareTo(BigDecimal.ZERO) <= 0)
                    ? BigDecimal.ONE
                    : scale2(ir.packMultiplier());
            BigDecimal unitPrice = scale2(ir.unitPrice());
            BigDecimal subtotal = ir.subtotal() != null && ir.subtotal().compareTo(BigDecimal.ZERO) > 0
                    ? scale2(ir.subtotal())
                    : scale2(unitPrice.multiply(qty));

            boolean shouldAdd = (req.mode() == ReceiptMode.INVENTORY_PURCHASE) && ir.addToInventory();
            Long resolvedProductId = ir.productId();

            if (shouldAdd) {
                BigDecimal totalUnitsAdded = scale2(qty.multiply(mult));
                Product product;
                if (resolvedProductId != null) {
                    product = productRepository.findById(resolvedProductId).orElse(null);
                } else {
                    product = null;
                }

                if (product == null) {
                    product = new Product();
                    product.setName(ir.normalizedName().trim());
                    product.setCategory(ir.productCategory() == null ? ProductCategory.DESPENSA : ir.productCategory());
                    product.setLocation(ir.location() == null ? ProductLocation.ALACENA : ir.location());
                    product.setQuantity(totalUnitsAdded);
                    product.setUnit(safeUnit(ir.unit()));
                    product.setMinStock(BigDecimal.ONE);
                    product.setDefaultPackMultiplier(mult);
                    product.setExpiryDate(ir.expiryDate());
                    product.setUpdatedAt(now);
                    product = productRepository.save(product);
                } else {
                    product.setQuantity(scale2(product.getQuantity().add(totalUnitsAdded)));
                    if (ir.expiryDate() != null) {
                        product.setExpiryDate(ir.expiryDate());
                    }
                    product.setUpdatedAt(now);
                    product = productRepository.save(product);
                }

                resolvedProductId = product.getId();
                inventoryLogRepository.save(new InventoryLog(
                        product.getId(),
                        actorUserId,
                        totalUnitsAdded,
                        product.getQuantity(),
                        InventoryLogSource.RECEIPT,
                        savedReceipt.getId(),
                        "Recibo " + savedReceipt.getStoreName() + " (" + qty + " × " + mult + ")"
                ));
                inventoryUpdated++;

                matcherService.learnAlias(ir.rawTicketName(), product.getId(), savedReceipt.getStoreName(), mult);
                aliasesLearned++;
            } else if (resolvedProductId != null) {
                // Even if not added to inventory, learn alias if user linked a product for price history
                matcherService.learnAlias(ir.rawTicketName(), resolvedProductId, savedReceipt.getStoreName(), mult);
                aliasesLearned++;
            }

            ReceiptItem ri = new ReceiptItem();
            ri.setReceiptId(savedReceipt.getId());
            ri.setRawTicketName(ir.rawTicketName().trim());
            ri.setNormalizedName(ir.normalizedName().trim());
            ri.setQuantity(qty);
            ri.setPackMultiplier(mult);
            ri.setUnitPrice(unitPrice);
            ri.setSubtotal(subtotal);
            ri.setAddedToInventory(shouldAdd);
            ri.setProductId(resolvedProductId);
            ri.setExpiryDate(ir.expiryDate());
            savedItems.add(itemRepository.save(ri));
        }

        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        ReceiptDtos.ReceiptResponse resp = toResponse(savedReceipt, savedItems, users);
        return new ReceiptDtos.ConfirmReceiptResponse(resp, inventoryUpdated, aliasesLearned);
    }

    @Transactional(readOnly = true)
    public List<ReceiptDtos.ReceiptResponse> listReceipts(YearMonth month, Long paidByUserId, String category) {
        List<Receipt> receipts;
        if (month != null) {
            receipts = receiptRepository.findByPurchaseDateBetweenOrderByPurchaseDateDescCreatedAtDesc(
                    month.atDay(1), month.atEndOfMonth()
            );
        } else {
            receipts = receiptRepository.findAllByOrderByPurchaseDateDescCreatedAtDesc();
        }

        String catFilter = (category == null || category.isBlank()) ? null : category.trim().toLowerCase(Locale.ROOT);
        List<Receipt> filtered = receipts.stream()
                .filter(r -> paidByUserId == null || Objects.equals(r.getPaidByUserId(), paidByUserId))
                .filter(r -> catFilter == null || r.getCategory().toLowerCase(Locale.ROOT).equals(catFilter))
                .toList();

        if (filtered.isEmpty()) return List.of();

        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        List<Long> ids = filtered.stream().map(Receipt::getId).toList();
        Map<Long, List<ReceiptItem>> itemsByReceipt = new HashMap<>();
        for (ReceiptItem ri : itemRepository.findByReceiptIdInOrderByIdAsc(ids)) {
            itemsByReceipt.computeIfAbsent(ri.getReceiptId(), k -> new ArrayList<>()).add(ri);
        }

        return filtered.stream()
                .map(r -> toResponse(r, itemsByReceipt.getOrDefault(r.getId(), List.of()), users))
                .toList();
    }

    @Transactional(readOnly = true)
    public ReceiptDtos.ReceiptResponse getReceipt(Long id) {
        Receipt r = receiptRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Recibo no encontrado."));
        List<ReceiptItem> items = itemRepository.findByReceiptIdOrderByIdAsc(id);
        return toResponse(r, items, taskMapper.loadUserRefMap());
    }

    @Transactional
    public void deleteReceipt(Long id) {
        if (!receiptRepository.existsById(id)) {
            throw new NoSuchElementException("Recibo no encontrado.");
        }
        receiptRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public ReceiptDtos.ExpenseSummaryResponse getExpenseSummary(YearMonth targetMonth) {
        YearMonth ym = targetMonth != null ? targetMonth : YearMonth.now(MERIDA_ZONE);
        List<Receipt> monthReceipts = receiptRepository.findByPurchaseDateBetweenOrderByPurchaseDateDescCreatedAtDesc(
                ym.atDay(1), ym.atEndOfMonth()
        );

        BigDecimal total = BigDecimal.ZERO;
        Map<Long, BigDecimal> personSum = new LinkedHashMap<>();
        Map<Long, Integer> personCount = new LinkedHashMap<>();
        Map<String, BigDecimal> catSum = new LinkedHashMap<>();
        Map<String, Integer> catCount = new LinkedHashMap<>();
        Map<String, BigDecimal> storeSum = new LinkedHashMap<>();
        Map<String, Integer> storeCount = new LinkedHashMap<>();

        List<User> activeUsers = userRepository.findByActiveTrueOrderByIdAsc();
        for (User u : activeUsers) {
            personSum.put(u.getId(), BigDecimal.ZERO);
            personCount.put(u.getId(), 0);
        }

        for (Receipt r : monthReceipts) {
            BigDecimal amt = r.getTotalAmount() == null ? BigDecimal.ZERO : r.getTotalAmount();
            total = total.add(amt);

            if (r.getPaidByUserId() != null) {
                personSum.merge(r.getPaidByUserId(), amt, BigDecimal::add);
                personCount.merge(r.getPaidByUserId(), 1, Integer::sum);
            }
            catSum.merge(r.getCategory(), amt, BigDecimal::add);
            catCount.merge(r.getCategory(), 1, Integer::sum);

            storeSum.merge(r.getStoreName(), amt, BigDecimal::add);
            storeCount.merge(r.getStoreName(), 1, Integer::sum);
        }

        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        List<ReceiptDtos.PersonSpendRow> byPerson = personSum.entrySet().stream()
                .map(e -> {
                    TaskDtos.UserRef ref = users.get(e.getKey());
                    if (ref == null) return null;
                    return new ReceiptDtos.PersonSpendRow(ref, scale2(e.getValue()), personCount.getOrDefault(e.getKey(), 0));
                })
                .filter(Objects::nonNull)
                .sorted(Comparator.comparing(ReceiptDtos.PersonSpendRow::totalAmount).reversed())
                .toList();

        List<ReceiptDtos.NamedSpendRow> byCategory = catSum.entrySet().stream()
                .map(e -> new ReceiptDtos.NamedSpendRow(e.getKey(), scale2(e.getValue()), catCount.getOrDefault(e.getKey(), 0)))
                .sorted(Comparator.comparing(ReceiptDtos.NamedSpendRow::totalAmount).reversed())
                .toList();

        List<ReceiptDtos.NamedSpendRow> byStore = storeSum.entrySet().stream()
                .map(e -> new ReceiptDtos.NamedSpendRow(e.getKey(), scale2(e.getValue()), storeCount.getOrDefault(e.getKey(), 0)))
                .sorted(Comparator.comparing(ReceiptDtos.NamedSpendRow::totalAmount).reversed())
                .toList();

        // 6-month trend ending at ym
        YearMonth startTrend = ym.minusMonths(5);
        List<Receipt> trendReceipts = receiptRepository.findByPurchaseDateBetweenOrderByPurchaseDateDescCreatedAtDesc(
                startTrend.atDay(1), ym.atEndOfMonth()
        );
        Map<YearMonth, BigDecimal> trendMap = new LinkedHashMap<>();
        for (int i = 5; i >= 0; i--) {
            trendMap.put(ym.minusMonths(i), BigDecimal.ZERO);
        }
        for (Receipt r : trendReceipts) {
            YearMonth rym = YearMonth.from(r.getPurchaseDate());
            if (trendMap.containsKey(rym)) {
                trendMap.merge(rym, r.getTotalAmount(), BigDecimal::add);
            }
        }
        List<ReceiptDtos.MonthlyTrendPoint> trend = trendMap.entrySet().stream()
                .map(e -> new ReceiptDtos.MonthlyTrendPoint(
                        e.getKey().toString(),
                        SHORT_MONTHS_ES[e.getKey().getMonthValue() - 1],
                        scale2(e.getValue())
                ))
                .toList();

        return new ReceiptDtos.ExpenseSummaryResponse(
                ym.toString(),
                scale2(total),
                monthReceipts.size(),
                byPerson,
                byCategory,
                byStore,
                trend
        );
    }

    @Transactional(readOnly = true)
    public ReceiptDtos.PriceHistoryResponse getPriceHistory(Long productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new NoSuchElementException("Producto no encontrado."));

        List<Object[]> rows = itemRepository.findPriceHistoryByProductId(productId);
        List<ReceiptDtos.PriceHistoryEntry> entries = new ArrayList<>();
        Map<String, List<BigDecimal>> pricesByStore = new LinkedHashMap<>();

        for (Object[] row : rows) {
            ReceiptItem ri = (ReceiptItem) row[0];
            Receipt r = (Receipt) row[1];

            BigDecimal totalUnits = ri.getQuantity().multiply(ri.getPackMultiplier());
            BigDecimal effectiveUnit = (totalUnits.compareTo(BigDecimal.ZERO) > 0 && ri.getSubtotal().compareTo(BigDecimal.ZERO) > 0)
                    ? ri.getSubtotal().divide(totalUnits, 2, RoundingMode.HALF_UP)
                    : scale2(ri.getUnitPrice());

            entries.add(new ReceiptDtos.PriceHistoryEntry(
                    r.getId(),
                    r.getPurchaseDate(),
                    r.getStoreName(),
                    ri.getQuantity(),
                    ri.getPackMultiplier(),
                    ri.getUnitPrice(),
                    effectiveUnit,
                    ri.getSubtotal()
            ));

            pricesByStore.computeIfAbsent(r.getStoreName(), k -> new ArrayList<>()).add(effectiveUnit);
        }

        BigDecimal latestPrice = entries.isEmpty() ? null : entries.get(0).effectiveUnitPrice();
        BigDecimal averagePrice = entries.isEmpty()
                ? null
                : entries.stream()
                        .map(ReceiptDtos.PriceHistoryEntry::effectiveUnitPrice)
                        .reduce(BigDecimal.ZERO, BigDecimal::add)
                        .divide(BigDecimal.valueOf(entries.size()), 2, RoundingMode.HALF_UP);

        List<ReceiptDtos.StorePriceSummary> byStore = new ArrayList<>();
        for (Map.Entry<String, List<BigDecimal>> e : pricesByStore.entrySet()) {
            List<BigDecimal> ps = e.getValue();
            BigDecimal latest = ps.get(0);
            BigDecimal min = ps.stream().min(BigDecimal::compareTo).orElse(latest);
            BigDecimal avg = ps.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                    .divide(BigDecimal.valueOf(ps.size()), 2, RoundingMode.HALF_UP);
            byStore.add(new ReceiptDtos.StorePriceSummary(e.getKey(), latest, min, avg, ps.size()));
        }
        byStore.sort(Comparator.comparing(ReceiptDtos.StorePriceSummary::avgPrice));

        String cheapestStore = byStore.isEmpty() ? null : byStore.get(0).storeName();

        return new ReceiptDtos.PriceHistoryResponse(
                product.getId(),
                product.getName(),
                product.getUnit(),
                latestPrice,
                averagePrice,
                cheapestStore,
                byStore,
                entries
        );
    }

    @Transactional(readOnly = true)
    public String exportExpensesCsv(YearMonth month) {
        List<Receipt> receipts = month != null
                ? receiptRepository.findByPurchaseDateBetweenOrderByPurchaseDateDescCreatedAtDesc(
                        month.atDay(1), month.atEndOfMonth())
                : receiptRepository.findAllByOrderByPurchaseDateDescCreatedAtDesc();

        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        StringBuilder sb = new StringBuilder();
        sb.append('\uFEFF'); // UTF-8 BOM for Excel / Google Sheets Spanish accents
        sb.append("ID,Fecha,Tienda,Categoria,Modo,PagadoPor,TotalMXN,ModeloIA,Notas\n");

        for (Receipt r : receipts) {
            String payer = r.getPaidByUserId() != null && users.containsKey(r.getPaidByUserId())
                    ? users.get(r.getPaidByUserId()).name()
                    : "";
            sb.append(r.getId()).append(',')
                    .append(r.getPurchaseDate()).append(',')
                    .append(csvEscape(r.getStoreName())).append(',')
                    .append(csvEscape(r.getCategory())).append(',')
                    .append(r.getMode().name()).append(',')
                    .append(csvEscape(payer)).append(',')
                    .append(scale2(r.getTotalAmount())).append(',')
                    .append(csvEscape(r.getModelUsed())).append(',')
                    .append(csvEscape(r.getNotes()))
                    .append('\n');
        }
        return sb.toString();
    }

    private ReceiptDtos.ReceiptResponse toResponse(
            Receipt r,
            List<ReceiptItem> items,
            Map<Long, TaskDtos.UserRef> users
    ) {
        List<ReceiptDtos.ReceiptItemResponse> itemDtos = items.stream()
                .map(i -> new ReceiptDtos.ReceiptItemResponse(
                        i.getId(),
                        i.getRawTicketName(),
                        i.getNormalizedName(),
                        i.getQuantity(),
                        i.getPackMultiplier(),
                        i.getUnitPrice(),
                        i.getSubtotal(),
                        i.isAddedToInventory(),
                        i.getProductId(),
                        i.getExpiryDate()
                ))
                .toList();

        return new ReceiptDtos.ReceiptResponse(
                r.getId(),
                r.getMode(),
                r.getStoreName(),
                r.getCategory(),
                r.getPurchaseDate(),
                r.getTotalAmount(),
                r.getPaidByUserId() == null ? null : users.get(r.getPaidByUserId()),
                r.getPhotoPath(),
                r.getPhotoPath() == null ? null : "/api/media/" + r.getPhotoPath(),
                r.getModelUsed(),
                r.getNotes(),
                r.getCreatedBy() == null ? null : users.get(r.getCreatedBy()),
                r.getCreatedAt(),
                itemDtos.size(),
                itemDtos
        );
    }

    private ProductCategory parseProductCategory(String raw) {
        if (raw == null || raw.isBlank()) return ProductCategory.DESPENSA;
        try {
            return ProductCategory.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (Exception e) {
            return ProductCategory.DESPENSA;
        }
    }

    private String safeUnit(String raw) {
        if (raw != null && VALID_UNITS.contains(raw.trim())) {
            return raw.trim();
        }
        return "pzas";
    }

    private BigDecimal scale2(BigDecimal v) {
        return v == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : v.setScale(2, RoundingMode.HALF_UP);
    }

    private String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    private String csvEscape(String raw) {
        if (raw == null) return "";
        String cleaned = raw.replace("\r", " ").replace("\n", " ");
        if (cleaned.contains(",") || cleaned.contains("\"")) {
            return "\"" + cleaned.replace("\"", "\"\"") + "\"";
        }
        return cleaned;
    }
}
