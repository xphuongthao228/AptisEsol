package com.example.aptis.repository;

import com.example.aptis.entity.Test;
import com.example.aptis.enums.TestMode;
import com.example.aptis.enums.SkillType;
import com.example.aptis.enums.TestStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TestRepository extends JpaRepository<Test, Long> {
    interface RapidSourceTest {
        Long getId();
        String getTitle();
    }

    @org.springframework.data.jpa.repository.Query("""
            select t.id as id, t.title as title from Test t
            where t.deletedAt is null and t.skill.type = :skill
              and (t.mode is null or t.mode = com.example.aptis.enums.TestMode.PRACTICE)
              and (lower(t.title) like :pattern escape '!' or t.id = :testId)
            order by t.id desc
            """)
    List<RapidSourceTest> searchRapidSources(@org.springframework.data.repository.query.Param("skill") SkillType skill,
            @org.springframework.data.repository.query.Param("pattern") String pattern,
            @org.springframework.data.repository.query.Param("testId") Long testId, Pageable page);

    @EntityGraph(attributePaths = "skill")
    List<Test> findByDeletedAtIsNull();

    List<Test> findBySkillIdAndModeAndStatusAndDeletedAtIsNullOrderByIdAsc(Long skillId, TestMode mode,
            TestStatus status);
}
