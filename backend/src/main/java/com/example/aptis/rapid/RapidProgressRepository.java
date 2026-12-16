package com.example.aptis.rapid;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RapidProgressRepository extends JpaRepository<RapidProgress, Long> {
    Optional<RapidProgress> findByLearnerAndLessonId(Long learner, Long lessonId);
    void deleteByLessonId(Long lessonId);
}
