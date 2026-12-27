package com.casahub.bill;

import com.casahub.task.TaskDtos;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public final class BillDtos {
    private BillDtos() {}

    public enum BillStatus {
        OVERDUE,
        DUE_SOON,
        UP_TO_DATE,
        INACTIVE
    }

    public enum DacStatus {
        NO_DATA,
        SAFE,
        WARNING,
        DANGER_DAC
    }

    public record BillPaymentResponse(
            Long id,
            Long billId,
            String periodLabel,
            LocalDate dueDate,
            LocalDate paidDate,
            BigDecimal amountPaid,
            Integer kwhConsumed,
            TaskDtos.UserRef paidBy,
            String proofPath,
            String proofUrl,
            Long linkedReceiptId,
            String notes,
            OffsetDateTime createdAt
    ) {}

    public record BillResponse(
            Long id,
            String name,
            String category,
            BillFrequency frequency,
            int dueDay,
            LocalDate nextDueDate,
            BigDecimal estimatedAmount,
            boolean tracksKwh,
            boolean active,
            String notes,
            BillStatus status,
            long daysUntilDue,
            int paymentCount,
            BillPaymentResponse lastPayment
    ) {}

    public record SaveBillRequest(
            @NotBlank(message = "El nombre del servicio es obligatorio.")
            @Size(max = 160)
            String name,
            @Size(max = 48)
            String category,
            @NotNull
            BillFrequency frequency,
            @Min(1) @Max(31)
            int dueDay,
            @NotNull
            LocalDate nextDueDate,
            @NotNull @DecimalMin("0.00")
            BigDecimal estimatedAmount,
            boolean tracksKwh,
            Boolean active,
            @Size(max = 2000)
            String notes
    ) {}

    public record PayBillRequest(
            @Size(max = 80)
            String periodLabel,
            LocalDate paidDate,
            @NotNull @DecimalMin("0.00")
            BigDecimal amountPaid,
            @Min(0)
            Integer kwhConsumed,
            Long paidByUserId,
            @Size(max = 300)
            String proofPath,
            @Size(max = 2000)
            String notes
    ) {}

    public record PayBillResponse(
            BillResponse bill,
            BillPaymentResponse payment,
            Long linkedReceiptId
    ) {}

    public record CfeHistoryPoint(
            Long paymentId,
            String periodLabel,
            LocalDate paidDate,
            int kwhConsumed,
            double monthlyEquivalentKwh,
            BigDecimal amountPaid,
            BigDecimal costPerKwh
    ) {}

    public record CfeMonitorResponse(
            int dacMonthlyLimitKwh,
            double rollingMonthlyAvgKwh,
            int percentOfDacLimit,
            DacStatus dacStatus,
            BigDecimal avgCostPerKwh,
            int periodsCounted,
            int monthsCovered,
            List<CfeHistoryPoint> history
    ) {}
}
