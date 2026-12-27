package com.casahub.bill;

import com.casahub.CasaHubApplication;
import com.casahub.common.AppSettingService;
import com.casahub.receipt.Receipt;
import com.casahub.receipt.ReceiptMode;
import com.casahub.receipt.ReceiptRepository;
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
public class BillService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);
    private static final String[] SHORT_MONTHS_ES = {
            "Ene", "Feb", "Mar", "Abr", "May", "Jun",
            "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
    };

    private final BillRepository billRepository;
    private final BillPaymentRepository paymentRepository;
    private final ReceiptRepository receiptRepository;
    private final AppSettingService settingService;
    private final TaskMapper taskMapper;

    public BillService(
            BillRepository billRepository,
            BillPaymentRepository paymentRepository,
            ReceiptRepository receiptRepository,
            AppSettingService settingService,
            TaskMapper taskMapper
    ) {
        this.billRepository = billRepository;
        this.paymentRepository = paymentRepository;
        this.receiptRepository = receiptRepository;
        this.settingService = settingService;
        this.taskMapper = taskMapper;
    }

    @Transactional(readOnly = true)
    public List<BillDtos.BillResponse> listAll() {
        List<Bill> bills = billRepository.findAllByOrderByActiveDescNextDueDateAsc();
        if (bills.isEmpty()) return List.of();

        LocalDate today = LocalDate.now(MERIDA_ZONE);
        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        List<Long> ids = bills.stream().map(Bill::getId).toList();

        Map<Long, List<BillPayment>> byBill = new HashMap<>();
        for (BillPayment p : paymentRepository.findByBillIdInOrderByPaidDateDescCreatedAtDesc(ids)) {
            byBill.computeIfAbsent(p.getBillId(), k -> new ArrayList<>()).add(p);
        }

        return bills.stream().map(b -> {
            List<BillPayment> history = byBill.getOrDefault(b.getId(), List.of());
            BillDtos.BillPaymentResponse last = history.isEmpty() ? null : toPaymentResponse(history.get(0), users);
            return toBillResponse(b, today, history.size(), last);
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<BillDtos.BillPaymentResponse> listPayments(Long billId) {
        if (!billRepository.existsById(billId)) {
            throw new NoSuchElementException("Servicio no encontrado.");
        }
        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        return paymentRepository.findByBillIdOrderByPaidDateDescCreatedAtDesc(billId).stream()
                .map(p -> toPaymentResponse(p, users))
                .toList();
    }

    @Transactional
    public BillDtos.BillResponse create(BillDtos.SaveBillRequest req) {
        Bill b = new Bill();
        applyFields(b, req);
        b.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        Bill saved = billRepository.save(b);
        return toBillResponse(saved, LocalDate.now(MERIDA_ZONE), 0, null);
    }

    @Transactional
    public BillDtos.BillResponse update(Long id, BillDtos.SaveBillRequest req) {
        Bill b = billRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Servicio no encontrado."));
        applyFields(b, req);
        b.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        Bill saved = billRepository.save(b);

        List<BillPayment> history = paymentRepository.findByBillIdOrderByPaidDateDescCreatedAtDesc(id);
        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        BillDtos.BillPaymentResponse last = history.isEmpty() ? null : toPaymentResponse(history.get(0), users);
        return toBillResponse(saved, LocalDate.now(MERIDA_ZONE), history.size(), last);
    }

    @Transactional
    public void delete(Long id) {
        if (!billRepository.existsById(id)) {
            throw new NoSuchElementException("Servicio no encontrado.");
        }
        billRepository.deleteById(id);
    }

    @Transactional
    public BillDtos.PayBillResponse registerPayment(Long billId, BillDtos.PayBillRequest req, Long actorUserId) {
        Bill bill = billRepository.findById(billId)
                .orElseThrow(() -> new NoSuchElementException("Servicio no encontrado."));

        LocalDate today = LocalDate.now(MERIDA_ZONE);
        LocalDate paidDate = req.paidDate() != null ? req.paidDate() : today;
        LocalDate originalDueDate = bill.getNextDueDate();
        BigDecimal amount = scale2(req.amountPaid());
        Long payerId = req.paidByUserId() != null ? req.paidByUserId() : actorUserId;

        String periodLabel = (req.periodLabel() != null && !req.periodLabel().isBlank())
                ? req.periodLabel().trim()
                : buildDefaultPeriodLabel(bill.getFrequency(), originalDueDate);

        // 1. Automatically create linked DIRECT_EXPENSE receipt in Expenses module
        Receipt receipt = new Receipt();
        receipt.setMode(ReceiptMode.DIRECT_EXPENSE);
        receipt.setStoreName(bill.getName());
        receipt.setCategory("Servicios");
        receipt.setPurchaseDate(paidDate);
        receipt.setTotalAmount(amount);
        receipt.setPaidByUserId(payerId);
        receipt.setPhotoPath(trimToNull(req.proofPath()));
        receipt.setNotes(
                req.kwhConsumed() != null
                        ? "Pago " + periodLabel + " (" + req.kwhConsumed() + " kWh)"
                        : "Pago de servicio: " + periodLabel
        );
        receipt.setCreatedBy(actorUserId);
        Receipt savedReceipt = receiptRepository.save(receipt);

        // 2. Save bill_payment record
        BillPayment payment = new BillPayment();
        payment.setBillId(bill.getId());
        payment.setPeriodLabel(periodLabel);
        payment.setDueDate(originalDueDate);
        payment.setPaidDate(paidDate);
        payment.setAmountPaid(amount);
        payment.setKwhConsumed(req.kwhConsumed());
        payment.setPaidByUserId(payerId);
        payment.setProofPath(trimToNull(req.proofPath()));
        payment.setLinkedReceiptId(savedReceipt.getId());
        payment.setNotes(trimToNull(req.notes()));
        BillPayment savedPayment = paymentRepository.save(payment);

        // 3. Advance next_due_date (+1 month for MONTHLY, +2 months for BIMONTHLY), clamped to valid day of month
        int monthsToAdd = bill.getFrequency() == BillFrequency.BIMONTHLY ? 2 : 1;
        LocalDate nextMonthBase = originalDueDate.plusMonths(monthsToAdd);
        int clampedDay = Math.min(bill.getDueDay(), nextMonthBase.lengthOfMonth());
        bill.setNextDueDate(nextMonthBase.withDayOfMonth(clampedDay));
        bill.setEstimatedAmount(amount);
        bill.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        Bill savedBill = billRepository.save(bill);

        Map<Long, TaskDtos.UserRef> users = taskMapper.loadUserRefMap();
        BillDtos.BillPaymentResponse payDto = toPaymentResponse(savedPayment, users);
        int totalPayments = paymentRepository.findByBillIdOrderByPaidDateDescCreatedAtDesc(billId).size();
        BillDtos.BillResponse billDto = toBillResponse(savedBill, today, totalPayments, payDto);

        return new BillDtos.PayBillResponse(billDto, payDto, savedReceipt.getId());
    }

    @Transactional(readOnly = true)
    public BillDtos.CfeMonitorResponse getCfeMonitor() {
        int dacLimit = Math.max(100, settingService.getInt("cfe_dac_monthly_limit_kwh", 1000));
        List<BillPayment> allKwhPayments = paymentRepository.findByKwhConsumedIsNotNullOrderByPaidDateAscCreatedAtAsc();

        if (allKwhPayments.isEmpty()) {
            return new BillDtos.CfeMonitorResponse(
                    dacLimit,
                    0.0,
                    0,
                    BillDtos.DacStatus.NO_DATA,
                    BigDecimal.ZERO,
                    0,
                    0,
                    List.of()
            );
        }

        Map<Long, Bill> billMap = new HashMap<>();
        for (Bill b : billRepository.findAll()) {
            billMap.put(b.getId(), b);
        }

        List<BillDtos.CfeHistoryPoint> history = new ArrayList<>();
        for (BillPayment p : allKwhPayments) {
            Bill bill = billMap.get(p.getBillId());
            int monthsInPeriod = (bill != null && bill.getFrequency() == BillFrequency.BIMONTHLY) ? 2 : 1;
            int kwh = p.getKwhConsumed();
            double monthlyEq = Math.round((kwh / (double) monthsInPeriod) * 10.0) / 10.0;
            BigDecimal costPerKwh = kwh > 0
                    ? p.getAmountPaid().divide(BigDecimal.valueOf(kwh), 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;

            history.add(new BillDtos.CfeHistoryPoint(
                    p.getId(),
                    p.getPeriodLabel(),
                    p.getPaidDate(),
                    kwh,
                    monthlyEq,
                    scale2(p.getAmountPaid()),
                    costPerKwh
            ));
        }

        // Compute 12-month rolling window from most recent payments backwards (up to 12 months)
        int monthsCovered = 0;
        long windowKwh = 0;
        BigDecimal windowAmount = BigDecimal.ZERO;
        int periodsCounted = 0;

        for (int i = allKwhPayments.size() - 1; i >= 0 && monthsCovered < 12; i--) {
            BillPayment p = allKwhPayments.get(i);
            Bill bill = billMap.get(p.getBillId());
            int m = (bill != null && bill.getFrequency() == BillFrequency.BIMONTHLY) ? 2 : 1;
            monthsCovered += m;
            windowKwh += p.getKwhConsumed();
            windowAmount = windowAmount.add(p.getAmountPaid());
            periodsCounted++;
        }

        double rollingMonthlyAvg = monthsCovered > 0
                ? Math.round((windowKwh / (double) monthsCovered) * 10.0) / 10.0
                : 0.0;

        int pct = (int) Math.round((rollingMonthlyAvg / dacLimit) * 100.0);
        BillDtos.DacStatus status;
        if (rollingMonthlyAvg >= dacLimit * 0.95) {
            status = BillDtos.DacStatus.DANGER_DAC;
        } else if (rollingMonthlyAvg >= dacLimit * 0.80) {
            status = BillDtos.DacStatus.WARNING;
        } else {
            status = BillDtos.DacStatus.SAFE;
        }

        BigDecimal avgCostPerKwh = windowKwh > 0
                ? windowAmount.divide(BigDecimal.valueOf(windowKwh), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        // Return last 12 points max for charting
        List<BillDtos.CfeHistoryPoint> chartHistory = history.size() > 12
                ? history.subList(history.size() - 12, history.size())
                : history;

        return new BillDtos.CfeMonitorResponse(
                dacLimit,
                rollingMonthlyAvg,
                pct,
                status,
                avgCostPerKwh,
                periodsCounted,
                monthsCovered,
                chartHistory
        );
    }

    private void applyFields(Bill b, BillDtos.SaveBillRequest req) {
        b.setName(req.name().trim());
        b.setCategory(req.category() == null || req.category().isBlank() ? "Servicios" : req.category().trim());
        b.setFrequency(req.frequency());
        b.setDueDay(req.dueDay());
        b.setNextDueDate(req.nextDueDate());
        b.setEstimatedAmount(scale2(req.estimatedAmount()));
        b.setTracksKwh(req.tracksKwh());
        if (req.active() != null) {
            b.setActive(req.active());
        }
        b.setNotes(trimToNull(req.notes()));
    }

    private BillDtos.BillResponse toBillResponse(
            Bill b,
            LocalDate today,
            int paymentCount,
            BillDtos.BillPaymentResponse lastPayment
    ) {
        long daysUntil = ChronoUnit.DAYS.between(today, b.getNextDueDate());
        BillDtos.BillStatus status;
        if (!b.isActive()) {
            status = BillDtos.BillStatus.INACTIVE;
        } else if (daysUntil < 0) {
            status = BillDtos.BillStatus.OVERDUE;
        } else if (daysUntil <= 7) {
            status = BillDtos.BillStatus.DUE_SOON;
        } else {
            status = BillDtos.BillStatus.UP_TO_DATE;
        }

        return new BillDtos.BillResponse(
                b.getId(),
                b.getName(),
                b.getCategory(),
                b.getFrequency(),
                b.getDueDay(),
                b.getNextDueDate(),
                b.getEstimatedAmount(),
                b.isTracksKwh(),
                b.isActive(),
                b.getNotes(),
                status,
                daysUntil,
                paymentCount,
                lastPayment
        );
    }

    private BillDtos.BillPaymentResponse toPaymentResponse(BillPayment p, Map<Long, TaskDtos.UserRef> users) {
        return new BillDtos.BillPaymentResponse(
                p.getId(),
                p.getBillId(),
                p.getPeriodLabel(),
                p.getDueDate(),
                p.getPaidDate(),
                p.getAmountPaid(),
                p.getKwhConsumed(),
                p.getPaidByUserId() == null ? null : users.get(p.getPaidByUserId()),
                p.getProofPath(),
                p.getProofPath() == null ? null : "/api/media/" + p.getProofPath(),
                p.getLinkedReceiptId(),
                p.getNotes(),
                p.getCreatedAt()
        );
    }

    private String buildDefaultPeriodLabel(BillFrequency freq, LocalDate dueDate) {
        if (freq == BillFrequency.BIMONTHLY) {
            LocalDate prev = dueDate.minusMonths(1);
            return SHORT_MONTHS_ES[prev.getMonthValue() - 1] + "–" + SHORT_MONTHS_ES[dueDate.getMonthValue() - 1] + " " + dueDate.getYear();
        }
        return SHORT_MONTHS_ES[dueDate.getMonthValue() - 1] + " " + dueDate.getYear();
    }

    private BigDecimal scale2(BigDecimal v) {
        return v == null ? BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP) : v.setScale(2, RoundingMode.HALF_UP);
    }

    private String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
