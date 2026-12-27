package com.casahub.inventory;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findAllByOrderByNameAsc();
    Optional<Product> findByBarcode(String barcode);
    boolean existsByBarcode(String barcode);
    boolean existsByBarcodeAndIdNot(String barcode, Long id);

    @Query(value = """
            SELECT p.* FROM products p
            WHERE similarity(LOWER(p.name), LOWER(:query)) > :threshold
            ORDER BY similarity(LOWER(p.name), LOWER(:query)) DESC
            LIMIT 1
            """, nativeQuery = true)
    Optional<Product> findBestTrigramMatch(@Param("query") String query, @Param("threshold") double threshold);
}
