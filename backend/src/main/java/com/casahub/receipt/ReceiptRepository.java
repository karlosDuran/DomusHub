package com.casahub.receipt;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface ReceiptRepository extends JpaRepository<Receipt, Long> {
    List<Receipt> findByPurchaseDateBetweenOrderByPurchaseDateDescCreatedAtDesc(LocalDate start, LocalDate end);
    List<Receipt> findAllByOrderByPurchaseDateDescCreatedAtDesc();
}
