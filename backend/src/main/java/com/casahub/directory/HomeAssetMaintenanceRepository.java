package com.casahub.directory;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface HomeAssetMaintenanceRepository extends JpaRepository<HomeAssetMaintenance, Long> {
    List<HomeAssetMaintenance> findAllByOrderByNextServiceDateAsc();
}
