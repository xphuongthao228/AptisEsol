package com.example.aptis.rapid;

import com.example.aptis.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Getter
@Setter
@Table(name = "rapid_key_lessons", indexes = {
    @Index(name = "idx_rapid_lesson_part", columnList = "skill,part,deleted_at"),
    @Index(name = "idx_rapid_lesson_updated", columnList = "updated_at")
})
public class RapidLesson extends BaseEntity {
    @Version
    private Long revision;
    @Column(nullable = false, length = 12)
    private String skill;
    @Column(nullable = false)
    private int part;
    @Column(nullable = false)
    private String title;
    @Column(length = 255)
    private String examVersion;
    @Column(name = "import_key", length = 36, unique = true)
    private String importKey;
    @Column(nullable = false, length = 16)
    private String status;
    @Column(nullable = false, length = 16)
    private String priority;
    @Column(nullable = false)
    private int displayOrder;
    private boolean complete;
    private int questionCount;
    @Column(columnDefinition = "longtext", nullable = false)
    private String document;
    @Column(columnDefinition = "longtext", nullable = false)
    private String searchText;
}
