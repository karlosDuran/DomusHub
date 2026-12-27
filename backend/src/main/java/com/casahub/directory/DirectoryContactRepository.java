package com.casahub.directory;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DirectoryContactRepository extends JpaRepository<DirectoryContact, Long> {
    List<DirectoryContact> findAllByOrderByFavoriteDescNameAsc();
}
