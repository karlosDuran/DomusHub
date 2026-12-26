package com.casahub.inventory;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProductAliasRepository extends JpaRepository<ProductAlias, Long> {
    Optional<ProductAlias> findFirstByNormalizedTicketTextOrderByTimesUsedDesc(String normalizedTicketText);
    List<ProductAlias> findByProductIdOrderByTimesUsedDesc(Long productId);
}
