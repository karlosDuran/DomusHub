package com.casahub.directory;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/directory")
public class DirectoryController {

    private final DirectoryService directoryService;

    public DirectoryController(DirectoryService directoryService) {
        this.directoryService = directoryService;
    }

    @GetMapping("/contacts")
    public List<DirectoryDtos.ContactResponse> listContacts(
            @RequestParam(required = false) ServiceType serviceType,
            @RequestParam(required = false) Boolean favoriteOnly,
            @RequestParam(required = false) String search
    ) {
        return directoryService.listContacts(serviceType, favoriteOnly, search);
    }

    @PostMapping("/contacts")
    public ResponseEntity<DirectoryDtos.ContactResponse> createContact(
            @Valid @RequestBody DirectoryDtos.SaveContactRequest req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(directoryService.createContact(req));
    }

    @PutMapping("/contacts/{id}")
    public DirectoryDtos.ContactResponse updateContact(
            @PathVariable Long id,
            @Valid @RequestBody DirectoryDtos.SaveContactRequest req
    ) {
        return directoryService.updateContact(id, req);
    }

    @PatchMapping("/contacts/{id}/favorite")
    public DirectoryDtos.ContactResponse toggleFavorite(@PathVariable Long id) {
        return directoryService.toggleFavorite(id);
    }

    @DeleteMapping("/contacts/{id}")
    public ResponseEntity<Void> deleteContact(@PathVariable Long id) {
        directoryService.deleteContact(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/maintenance")
    public List<DirectoryDtos.MaintenanceResponse> listMaintenance() {
        return directoryService.listMaintenance();
    }

    @PostMapping("/maintenance")
    public ResponseEntity<DirectoryDtos.MaintenanceResponse> createMaintenance(
            @Valid @RequestBody DirectoryDtos.SaveMaintenanceRequest req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(directoryService.createMaintenance(req));
    }

    @PutMapping("/maintenance/{id}")
    public DirectoryDtos.MaintenanceResponse updateMaintenance(
            @PathVariable Long id,
            @Valid @RequestBody DirectoryDtos.SaveMaintenanceRequest req
    ) {
        return directoryService.updateMaintenance(id, req);
    }

    @PostMapping("/maintenance/{id}/complete")
    public DirectoryDtos.MaintenanceResponse completeMaintenance(
            @PathVariable Long id,
            @RequestBody(required = false) DirectoryDtos.CompleteMaintenanceRequest req
    ) {
        return directoryService.completeMaintenance(id, req);
    }

    @DeleteMapping("/maintenance/{id}")
    public ResponseEntity<Void> deleteMaintenance(@PathVariable Long id) {
        directoryService.deleteMaintenance(id);
        return ResponseEntity.noContent().build();
    }
}
