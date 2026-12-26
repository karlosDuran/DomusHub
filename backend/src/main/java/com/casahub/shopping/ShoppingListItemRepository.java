package com.casahub.shopping;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ShoppingListItemRepository extends JpaRepository<ShoppingListItem, Long> {
    List<ShoppingListItem> findAllByOrderByCheckedAscCategoryAscCreatedAtDesc();
    List<ShoppingListItem> findByCheckedTrue();
    boolean existsByProductIdAndCheckedFalse(Long productId);
    Optional<ShoppingListItem> findFirstByProductIdAndCheckedFalse(Long productId);
    long countByCheckedFalse();
}
