package com.casahub.security;

import jakarta.persistence.*;

import java.time.OffsetDateTime;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserRole role = UserRole.MEMBER;

    @Column(name = "pin_hash", nullable = false, length = 255)
    private String pinHash;

    @Column(name = "avatar_color", nullable = false, length = 20)
    private String avatarColor = "#2563EB";

    @Column(name = "avatar_initials", nullable = false, length = 4)
    private String avatarInitials;

    @Column(length = 150)
    private String email;

    @Column(name = "must_change_pin", nullable = false)
    private boolean mustChangePin = false;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    public User() {}

    public User(String name, UserRole role, String pinHash, String avatarColor, String avatarInitials, String email, boolean mustChangePin) {
        this.name = name;
        this.role = role;
        this.pinHash = pinHash;
        this.avatarColor = avatarColor;
        this.avatarInitials = avatarInitials;
        this.email = email;
        this.mustChangePin = mustChangePin;
        this.active = true;
        this.createdAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public UserRole getRole() { return role; }
    public void setRole(UserRole role) { this.role = role; }
    public String getPinHash() { return pinHash; }
    public void setPinHash(String pinHash) { this.pinHash = pinHash; }
    public String getAvatarColor() { return avatarColor; }
    public void setAvatarColor(String avatarColor) { this.avatarColor = avatarColor; }
    public String getAvatarInitials() { return avatarInitials; }
    public void setAvatarInitials(String avatarInitials) { this.avatarInitials = avatarInitials; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public boolean isMustChangePin() { return mustChangePin; }
    public void setMustChangePin(boolean mustChangePin) { this.mustChangePin = mustChangePin; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
}
