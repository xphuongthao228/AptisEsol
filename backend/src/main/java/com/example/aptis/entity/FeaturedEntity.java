package com.example.aptis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;

@MappedSuperclass
public abstract class FeaturedEntity extends BaseEntity {
    @Column(nullable = false)
    private boolean featured;

    @Column(name = "fire_level")
    private Integer fireLevel;

    public boolean isFeatured() {
        return featured;
    }

    public int getFireLevel() {
        return featured ? (fireLevel == null ? 1 : fireLevel) : 0;
    }

    public void setFeatured(boolean enabled) {
        setFireLevel(enabled ? Math.max(1, getFireLevel()) : 0);
    }

    public void setFireLevel(int level) {
        if (level < 0 || level > 3) throw new IllegalArgumentException("Invalid fire level");
        fireLevel = level;
        featured = level > 0;
    }
}
