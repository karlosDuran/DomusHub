package com.casahub.directory;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public final class DirectoryDtos {
    private DirectoryDtos() {}

    public enum MaintenanceStatus {
        OVERDUE,
        DUE_SOON,
        OK
    }

    public record ContactResponse(
            Long id,
            String name,
            ServiceType serviceType,
            String phone,
            String whatsapp,
            String accountNumber,
            String scheduleNotes,
            String notes,
            boolean favorite
    ) {}

    public record SaveContactRequest(
            @NotBlank(message = "El nombre del contacto es obligatorio.")
            @Size(max = 160)
            String name,
            @NotNull
            ServiceType serviceType,
            @Size(max = 40)
            String phone,
            @Size(max = 40)
            String whatsapp,
            @Size(max = 100)
            String accountNumber,
            @Size(max = 200)
            String scheduleNotes,
            @Size(max = 2000)
            String notes,
            Boolean favorite
    ) {}

    public record MaintenanceResponse(
            Long id,
            String name,
            AssetCategory category,
            LocalDate lastServiceDate,
            int intervalMonths,
            LocalDate nextServiceDate,
            LocalDate warrantyExpiry,
            String warrantyPhotoPath,
            String warrantyPhotoUrl,
            Long contactId,
            String contactName,
            String contactPhone,
            String notes,
            MaintenanceStatus status,
            long daysUntilService,
            boolean warrantyActive
    ) {}

    public record SaveMaintenanceRequest(
            @NotBlank(message = "El nombre del equipo o mantenimiento es obligatorio.")
            @Size(max = 160)
            String name,
            @NotNull
            AssetCategory category,
            LocalDate lastServiceDate,
            @Min(1)
            int intervalMonths,
            LocalDate nextServiceDate,
            LocalDate warrantyExpiry,
            @Size(max = 300)
            String warrantyPhotoPath,
            Long contactId,
            @Size(max = 2000)
            String notes
    ) {}

    public record CompleteMaintenanceRequest(
            LocalDate serviceDate,
            @Size(max = 2000)
            String notes
    ) {}
}
