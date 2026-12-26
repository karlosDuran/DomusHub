package com.casahub.security;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UserRepository extends JpaRepository<User, Long> {
    List<User> findByActiveTrueOrderByIdAsc();
    List<User> findAllByOrderByIdAsc();
    long countByRoleAndActiveTrue(UserRole role);
}
