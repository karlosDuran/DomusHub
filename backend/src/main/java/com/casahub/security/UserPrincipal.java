package com.casahub.security;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

public class UserPrincipal implements UserDetails {

    private final Long id;
    private final String name;
    private final UserRole role;
    private final String pinHash;
    private final boolean active;

    public UserPrincipal(User user) {
        this.id = user.getId();
        this.name = user.getName();
        this.role = user.getRole();
        this.pinHash = user.getPinHash();
        this.active = user.isActive();
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public UserRole getRole() { return role; }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getPassword() { return pinHash; }

    @Override
    public String getUsername() { return String.valueOf(id); }

    @Override
    public boolean isAccountNonExpired() { return true; }

    @Override
    public boolean isAccountNonLocked() { return active; }

    @Override
    public boolean isCredentialsNonExpired() { return true; }

    @Override
    public boolean isEnabled() { return active; }
}
