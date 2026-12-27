package com.casahub.directory;

import com.casahub.CasaHubApplication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class DirectoryService {

    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);

    private final DirectoryContactRepository contactRepository;
    private final HomeAssetMaintenanceRepository maintenanceRepository;

    public DirectoryService(
            DirectoryContactRepository contactRepository,
            HomeAssetMaintenanceRepository maintenanceRepository
    ) {
        this.contactRepository = contactRepository;
        this.maintenanceRepository = maintenanceRepository;
    }

    @Transactional(readOnly = true)
    public List<DirectoryDtos.ContactResponse> listContacts(
            ServiceType serviceType,
            Boolean favoriteOnly,
            String search
    ) {
        String q = (search == null || search.isBlank()) ? null : search.trim().toLowerCase(Locale.ROOT);
        return contactRepository.findAllByOrderByFavoriteDescNameAsc().stream()
                .filter(c -> serviceType == null || c.getServiceType() == serviceType)
                .filter(c -> !Boolean.TRUE.equals(favoriteOnly) || c.isFavorite())
                .filter(c -> q == null
                        || c.getName().toLowerCase(Locale.ROOT).contains(q)
                        || (c.getAccountNumber() != null && c.getAccountNumber().toLowerCase(Locale.ROOT).contains(q))
                        || (c.getNotes() != null && c.getNotes().toLowerCase(Locale.ROOT).contains(q)))
                .map(this::toContactResponse)
                .toList();
    }

    @Transactional
    public DirectoryDtos.ContactResponse createContact(DirectoryDtos.SaveContactRequest req) {
        DirectoryContact c = new DirectoryContact();
        applyContact(c, req);
        c.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        return toContactResponse(contactRepository.save(c));
    }

    @Transactional
    public DirectoryDtos.ContactResponse updateContact(Long id, DirectoryDtos.SaveContactRequest req) {
        DirectoryContact c = contactRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Contacto no encontrado."));
        applyContact(c, req);
        c.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        return toContactResponse(contactRepository.save(c));
    }

    @Transactional
    public DirectoryDtos.ContactResponse toggleFavorite(Long id) {
        DirectoryContact c = contactRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Contacto no encontrado."));
        c.setFavorite(!c.isFavorite());
        c.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        return toContactResponse(contactRepository.save(c));
    }

    @Transactional
    public void deleteContact(Long id) {
        if (!contactRepository.existsById(id)) {
            throw new NoSuchElementException("Contacto no encontrado.");
        }
        contactRepository.deleteById(id);
    }

    @Transactional(readOnly = true)
    public List<DirectoryDtos.MaintenanceResponse> listMaintenance() {
        LocalDate today = LocalDate.now(MERIDA_ZONE);
        Map<Long, DirectoryContact> contacts = new HashMap<>();
        for (DirectoryContact c : contactRepository.findAll()) {
            contacts.put(c.getId(), c);
        }
        return maintenanceRepository.findAllByOrderByNextServiceDateAsc().stream()
                .map(m -> toMaintenanceResponse(m, contacts, today))
                .toList();
    }

    @Transactional
    public DirectoryDtos.MaintenanceResponse createMaintenance(DirectoryDtos.SaveMaintenanceRequest req) {
        HomeAssetMaintenance m = new HomeAssetMaintenance();
        applyMaintenance(m, req);
        m.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        HomeAssetMaintenance saved = maintenanceRepository.save(m);
        return toMaintenanceResponse(saved, loadContactMap(), LocalDate.now(MERIDA_ZONE));
    }

    @Transactional
    public DirectoryDtos.MaintenanceResponse updateMaintenance(Long id, DirectoryDtos.SaveMaintenanceRequest req) {
        HomeAssetMaintenance m = maintenanceRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Mantenimiento no encontrado."));
        applyMaintenance(m, req);
        m.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        HomeAssetMaintenance saved = maintenanceRepository.save(m);
        return toMaintenanceResponse(saved, loadContactMap(), LocalDate.now(MERIDA_ZONE));
    }

    @Transactional
    public DirectoryDtos.MaintenanceResponse completeMaintenance(Long id, DirectoryDtos.CompleteMaintenanceRequest req) {
        HomeAssetMaintenance m = maintenanceRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Mantenimiento no encontrado."));

        LocalDate today = LocalDate.now(MERIDA_ZONE);
        LocalDate serviceDate = (req != null && req.serviceDate() != null) ? req.serviceDate() : today;
        m.setLastServiceDate(serviceDate);
        m.setNextServiceDate(serviceDate.plusMonths(Math.max(1, m.getIntervalMonths())));
        if (req != null && req.notes() != null && !req.notes().isBlank()) {
            m.setNotes(req.notes().trim());
        }
        m.setUpdatedAt(OffsetDateTime.now(MERIDA_ZONE));
        HomeAssetMaintenance saved = maintenanceRepository.save(m);
        return toMaintenanceResponse(saved, loadContactMap(), today);
    }

    @Transactional
    public void deleteMaintenance(Long id) {
        if (!maintenanceRepository.existsById(id)) {
            throw new NoSuchElementException("Mantenimiento no encontrado.");
        }
        maintenanceRepository.deleteById(id);
    }

    private void applyContact(DirectoryContact c, DirectoryDtos.SaveContactRequest req) {
        c.setName(req.name().trim());
        c.setServiceType(req.serviceType());
        c.setPhone(trimToNull(req.phone()));
        c.setWhatsapp(trimToNull(req.whatsapp()));
        c.setAccountNumber(trimToNull(req.accountNumber()));
        c.setScheduleNotes(trimToNull(req.scheduleNotes()));
        c.setNotes(trimToNull(req.notes()));
        if (req.favorite() != null) {
            c.setFavorite(req.favorite());
        }
    }

    private void applyMaintenance(HomeAssetMaintenance m, DirectoryDtos.SaveMaintenanceRequest req) {
        LocalDate today = LocalDate.now(MERIDA_ZONE);
        int interval = Math.max(1, req.intervalMonths());
        LocalDate nextDate = req.nextServiceDate();
        if (nextDate == null) {
            LocalDate base = req.lastServiceDate() != null ? req.lastServiceDate() : today;
            nextDate = base.plusMonths(interval);
        }

        m.setName(req.name().trim());
        m.setCategory(req.category());
        m.setLastServiceDate(req.lastServiceDate());
        m.setIntervalMonths(interval);
        m.setNextServiceDate(nextDate);
        m.setWarrantyExpiry(req.warrantyExpiry());
        m.setWarrantyPhotoPath(trimToNull(req.warrantyPhotoPath()));
        m.setContactId(req.contactId());
        m.setNotes(trimToNull(req.notes()));
    }

    private DirectoryDtos.ContactResponse toContactResponse(DirectoryContact c) {
        return new DirectoryDtos.ContactResponse(
                c.getId(),
                c.getName(),
                c.getServiceType(),
                c.getPhone(),
                c.getWhatsapp(),
                c.getAccountNumber(),
                c.getScheduleNotes(),
                c.getNotes(),
                c.isFavorite()
        );
    }

    private DirectoryDtos.MaintenanceResponse toMaintenanceResponse(
            HomeAssetMaintenance m,
            Map<Long, DirectoryContact> contacts,
            LocalDate today
    ) {
        long daysUntil = ChronoUnit.DAYS.between(today, m.getNextServiceDate());
        DirectoryDtos.MaintenanceStatus status;
        if (daysUntil < 0) {
            status = DirectoryDtos.MaintenanceStatus.OVERDUE;
        } else if (daysUntil <= 14) {
            status = DirectoryDtos.MaintenanceStatus.DUE_SOON;
        } else {
            status = DirectoryDtos.MaintenanceStatus.OK;
        }

        boolean warrantyActive = m.getWarrantyExpiry() != null && !m.getWarrantyExpiry().isBefore(today);
        DirectoryContact contact = m.getContactId() == null ? null : contacts.get(m.getContactId());

        return new DirectoryDtos.MaintenanceResponse(
                m.getId(),
                m.getName(),
                m.getCategory(),
                m.getLastServiceDate(),
                m.getIntervalMonths(),
                m.getNextServiceDate(),
                m.getWarrantyExpiry(),
                m.getWarrantyPhotoPath(),
                m.getWarrantyPhotoPath() == null ? null : "/api/media/" + m.getWarrantyPhotoPath(),
                m.getContactId(),
                contact == null ? null : contact.getName(),
                contact == null ? null : (contact.getPhone() != null ? contact.getPhone() : contact.getWhatsapp()),
                m.getNotes(),
                status,
                daysUntil,
                warrantyActive
        );
    }

    private Map<Long, DirectoryContact> loadContactMap() {
        Map<Long, DirectoryContact> map = new HashMap<>();
        for (DirectoryContact c : contactRepository.findAll()) {
            map.put(c.getId(), c);
        }
        return map;
    }

    private String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
