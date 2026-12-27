package com.casahub.receipt;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ReceiptItemRepository extends JpaRepository<ReceiptItem, Long> {
    List<ReceiptItem> findByReceiptIdOrderByIdAsc(Long receiptId);
    List<ReceiptItem> findByReceiptIdInOrderByIdAsc(Collection<Long> receiptIds);

    @Query("""
            SELECT ri, r
            FROM ReceiptItem ri
            JOIN Receipt r ON ri.receiptId = r.id
            WHERE ri.productId = :productId
            ORDER BY r.purchaseDate DESC, r.createdAt DESC
            """)
    List<Object[]> findPriceHistoryByProductId(@Param("productId") Long productId);
}
