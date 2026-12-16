package com.example.aptis.repository;
import com.example.aptis.entity.DiscountCode;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
public interface DiscountCodeRepository extends JpaRepository<DiscountCode,Long> {
 @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
 Optional<DiscountCode> findLockedByCode(String code);
 @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
 Optional<DiscountCode> findLockedById(Long id);
 Optional<DiscountCode> findByCode(String code);
 java.util.List<DiscountCode> findByActiveTrueAndStartsAtLessThanEqualAndEndsAtGreaterThanOrderByEndsAtAsc(java.time.Instant startsAt, java.time.Instant endsAt);
}
