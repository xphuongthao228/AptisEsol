package com.example.aptis.repository;

import com.example.aptis.entity.Prediction;
import com.example.aptis.enums.SkillType;
import com.example.aptis.enums.TestStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PredictionRepository extends JpaRepository<Prediction, Long> {
    @Query("""
            select p from Prediction p
            where p.deletedAt is null
              and coalesce(p.rapidKey, false) = :rapidKey
              and (:skill is null or p.skill = :skill)
              and (:status is null or p.status = :status)
            order by p.priority asc, p.updatedAt desc
            """)
    List<Prediction> findVisible(@Param("rapidKey") boolean rapidKey,
            @Param("skill") SkillType skill, @Param("status") TestStatus status);
}
