package com.example.aptis.rapid;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import java.util.Optional;

public interface RapidLessonRepository extends JpaRepository<RapidLesson, Long>, JpaSpecificationExecutor<RapidLesson> {
    Optional<RapidLesson> findFirstBySkillAndPartAndTitleIgnoreCaseAndExamVersionAndDeletedAtIsNullOrderByIdAsc(
            String skill, int part, String title, String examVersion);
    Optional<RapidLesson> findFirstBySkillAndPartAndTitleIgnoreCaseAndExamVersionAndDeletedAtIsNotNullOrderByDeletedAtDescIdDesc(
            String skill, int part, String title, String examVersion);
    Optional<RapidLesson> findByImportKey(String importKey);
}
