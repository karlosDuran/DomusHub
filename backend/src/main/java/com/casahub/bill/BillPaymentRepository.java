package com.casahub.bill;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface BillPaymentRepository extends JpaRepository<BillPayment, Long> {
    List<BillPayment> findByBillIdOrderByPaidDateDescCreatedAtDesc(Long billId);
    List<BillPayment> findByBillIdInOrderByPaidDateDescCreatedAtDesc(Collection<Long> billIds);
    List<BillPayment> findByKwhConsumedIsNotNullOrderByPaidDateAscCreatedAtAsc();
}
