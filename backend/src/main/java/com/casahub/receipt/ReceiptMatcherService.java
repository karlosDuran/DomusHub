package com.casahub.receipt;

import com.casahub.CasaHubApplication;
import com.casahub.inventory.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Locale;
import java.util.Optional;

@Service
public class ReceiptMatcherService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);
    private static final double TRIGRAM_THRESHOLD = 0.30;

    private final ProductAliasRepository aliasRepository;
    private final ProductRepository productRepository;

    public ReceiptMatcherService(
            ProductAliasRepository aliasRepository,
            ProductRepository productRepository
    ) {
        this.aliasRepository = aliasRepository;
        this.productRepository = productRepository;
    }

    public static String normalizeTicketText(String raw) {
        if (raw == null) return "";
        String decomposed = Normalizer.normalize(raw, Normalizer.Form.NFD);
        String noAccents = decomposed.replaceAll("\\p{M}+", "");
        return noAccents
                .toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9 ]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    @Transactional(readOnly = true)
    public MatchResult match(String rawTicketName, String cleanName) {
        String normRaw = normalizeTicketText(rawTicketName);
        String normClean = normalizeTicketText(cleanName);

        // 1. Exact alias hit on raw ticket text (highest precision for Chedraui abbreviations)
        Optional<ProductAlias> aliasOpt = normRaw.isEmpty()
                ? Optional.empty()
                : aliasRepository.findFirstByNormalizedTicketTextOrderByTimesUsedDesc(normRaw);

        if (aliasOpt.isEmpty() && !normClean.isEmpty() && !normClean.equals(normRaw)) {
            aliasOpt = aliasRepository.findFirstByNormalizedTicketTextOrderByTimesUsedDesc(normClean);
        }

        if (aliasOpt.isPresent()) {
            ProductAlias alias = aliasOpt.get();
            Optional<Product> prodOpt = productRepository.findById(alias.getProductId());
            if (prodOpt.isPresent()) {
                Product p = prodOpt.get();
                return new MatchResult(
                        p.getId(),
                        p.getName(),
                        alias.getPackMultiplier(),
                        "ALIAS",
                        p.getLocation(),
                        p.getCategory(),
                        p.getUnit()
                );
            }
        }

        // 2. PostgreSQL pg_trgm similarity match on products.name
        Optional<Product> simOpt = (cleanName != null && !cleanName.isBlank())
                ? productRepository.findBestTrigramMatch(cleanName.trim(), TRIGRAM_THRESHOLD)
                : Optional.empty();
        if (simOpt.isEmpty() && rawTicketName != null && !rawTicketName.isBlank()) {
            simOpt = productRepository.findBestTrigramMatch(rawTicketName.trim(), TRIGRAM_THRESHOLD);
        }

        if (simOpt.isPresent()) {
            Product p = simOpt.get();
            return new MatchResult(
                    p.getId(),
                    p.getName(),
                    p.getDefaultPackMultiplier() != null ? p.getDefaultPackMultiplier() : BigDecimal.ONE,
                    "SIMILARITY",
                    p.getLocation(),
                    p.getCategory(),
                    p.getUnit()
            );
        }

        // 3. New product suggestion
        return new MatchResult(null, null, BigDecimal.ONE, "NEW", ProductLocation.ALACENA, ProductCategory.DESPENSA, "pzas");
    }

    @Transactional
    public void learnAlias(String rawTicketName, Long productId, String storeName, BigDecimal packMultiplier) {
        String normalized = normalizeTicketText(rawTicketName);
        if (normalized.isEmpty() || productId == null) return;

        BigDecimal mult = (packMultiplier == null || packMultiplier.compareTo(BigDecimal.ZERO) <= 0)
                ? BigDecimal.ONE
                : packMultiplier.setScale(2, RoundingMode.HALF_UP);

        ProductAlias alias = aliasRepository.findFirstByNormalizedTicketTextOrderByTimesUsedDesc(normalized)
                .orElseGet(ProductAlias::new);

        alias.setNormalizedTicketText(normalized);
        alias.setRawSample(rawTicketName.length() > 240 ? rawTicketName.substring(0, 240) : rawTicketName);
        alias.setProductId(productId);
        if (storeName != null && !storeName.isBlank()) {
            alias.setStoreName(storeName.trim());
        }
        alias.setPackMultiplier(mult);
        alias.setTimesUsed(alias.getId() == null ? 1 : alias.getTimesUsed() + 1);
        alias.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        aliasRepository.save(alias);
    }

    public record MatchResult(
            Long productId,
            String productName,
            BigDecimal packMultiplier,
            String matchSource,
            ProductLocation location,
            ProductCategory category,
            String unit
    ) {}
}
