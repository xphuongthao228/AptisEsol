package com.example.aptis.rapid;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Getter
@Setter
@Table(name = "rapid_key_progress", uniqueConstraints =
    @UniqueConstraint(name = "uk_rapid_progress_user_lesson", columnNames = {"learner", "lesson_id"}))
public class RapidProgress {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false)
    private Long learner;
    @Column(name = "lesson_id", nullable = false)
    private Long lessonId;
    @Version
    private Long revision;
    @Column(nullable = false, columnDefinition = "longtext")
    private String answers;
}
